using System;
using UnityEngine;

namespace CrownOfDynasties.Core
{
    // Mirrors server/src/kingdom.ts geometry so the client can draw rings and move march tokens
    // smoothly between server refreshes. Map units: 600 x 600, centre (300, 300), y grows "north"
    // (up on screen).
    public static class KingdomMapMath
    {
        public const float MapSize = 600f;
        public static readonly Vector2 Center = new Vector2(300f, 300f);
        public static readonly float[] RingRadii = { 25f, 90f, 180f, 290f };
        public static readonly string[] RingNames = { "Central Wonder", "Imperial Ring", "Guild Zones", "Starter Lands" };

        public static int RingOf(Vector2 p)
        {
            float r = Vector2.Distance(p, Center);
            for (int i = 0; i < RingRadii.Length; i++) if (r < RingRadii[i]) return i;
            return -1;
        }

        public static string RingName(Vector2 p)
        {
            int ring = RingOf(p);
            return ring >= 0 ? RingNames[ring] : "Sea";
        }

        public static float PathLength(Vector2[] path)
        {
            float total = 0f;
            for (int i = 1; i < path.Length; i++) total += Vector2.Distance(path[i - 1], path[i]);
            return total;
        }

        public static Vector2 PointAlong(Vector2[] path, float progress)
        {
            if (path == null || path.Length == 0) return Vector2.zero;
            if (path.Length == 1) return path[0];
            float p = Mathf.Clamp01(progress);
            float remaining = PathLength(path) * p;
            for (int i = 1; i < path.Length; i++)
            {
                float seg = Vector2.Distance(path[i - 1], path[i]);
                if (remaining <= seg || i == path.Length - 1)
                {
                    float t = seg > 0f ? Mathf.Min(1f, remaining / seg) : 1f;
                    return Vector2.Lerp(path[i - 1], path[i], t);
                }
                remaining -= seg;
            }
            return path[path.Length - 1];
        }

        public enum MarchPhase { Outbound, Gathering, Returning, Done }

        // Same timeline rules as the server's marchPhase().
        public static MarchPhase PhaseAt(long now, long arriveAt, long gatherEndAt, long returnAt, bool recalled)
        {
            if (!recalled && now < arriveAt) return MarchPhase.Outbound;
            if (!recalled && now < gatherEndAt) return MarchPhase.Gathering;
            if (now < returnAt) return MarchPhase.Returning;
            return MarchPhase.Done;
        }

        // Position at a fractional server time (seconds), matching the server's marchPosition().
        public static Vector2 MarchPosition(Vector2[] path, double now, long departAt, long arriveAt, long gatherEndAt,
                                            long returnStartAt, float returnFromProgress, long returnAt, bool recalled)
        {
            var phase = PhaseAt((long)Math.Floor(now), arriveAt, gatherEndAt, returnAt, recalled);
            switch (phase)
            {
                case MarchPhase.Outbound:
                    return PointAlong(path, (float)((now - departAt) / Math.Max(1, arriveAt - departAt)));
                case MarchPhase.Gathering:
                    return path[path.Length - 1];
                case MarchPhase.Returning:
                    float t = (float)((now - returnStartAt) / Math.Max(1, returnAt - returnStartAt));
                    return PointAlong(path, returnFromProgress * (1f - Mathf.Clamp01(t)));
                default:
                    return path[0];
            }
        }

        public static string FormatDuration(long seconds)
        {
            if (seconds < 0) seconds = 0;
            long h = seconds / 3600, m = (seconds % 3600) / 60, s = seconds % 60;
            return h > 0 ? $"{h}:{m:00}:{s:00}" : $"{m}:{s:00}";
        }

        // `realm` is the Kingdom number (package 46); coordinates are per Kingdom.
        public static string FormatCoords(Vector2 p, int realm = 1) => $"#{Math.Max(1, realm)} X:{Mathf.RoundToInt(p.x)} Y:{Mathf.RoundToInt(p.y)}";

        // Parses "X:450 Y:612", "450,612", "#1 X:450 Y:612" (any Kingdom number) or "450 612". Returns false if invalid.
        public static bool TryParseCoords(string text, out Vector2 p)
        {
            p = Vector2.zero;
            if (string.IsNullOrWhiteSpace(text)) return false;
            string s = System.Text.RegularExpressions.Regex.Replace(text.ToUpperInvariant(), @"#\d+", " ").Replace("X:", " ").Replace("Y:", " ").Replace(",", " ");
            var parts = s.Split(new[] { ' ', '\t' }, StringSplitOptions.RemoveEmptyEntries);
            if (parts.Length != 2) return false;
            if (!float.TryParse(parts[0], System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out float x)) return false;
            if (!float.TryParse(parts[1], System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out float y)) return false;
            if (x < 0 || y < 0 || x > MapSize || y > MapSize) return false;
            p = new Vector2(x, y);
            return true;
        }
    }

    // Pan/zoom camera over the map: converts between map units and screen (canvas) pixels.
    public class MapCamera
    {
        public const float BasePixelsPerUnit = 24f;
        public const float MinZoom = 0.25f;
        public const float MaxZoom = 2.5f;

        public Vector2 Focus = KingdomMapMath.Center; // map point at the centre of the view
        public float Zoom = 1f;

        public float PixelsPerUnit => BasePixelsPerUnit * Zoom;

        public Vector2 MapToView(Vector2 map) => (map - Focus) * PixelsPerUnit;

        public Vector2 ViewToMap(Vector2 view) => Focus + view / PixelsPerUnit;

        public void PanByPixels(Vector2 pixelDelta)
        {
            Focus -= pixelDelta / PixelsPerUnit;
            Clamp();
        }

        // Zooms keeping the map point under `viewAnchor` (pixels from the view centre) fixed on screen.
        public void ZoomAround(float factor, Vector2 viewAnchor)
        {
            Vector2 before = ViewToMap(viewAnchor);
            Zoom = Mathf.Clamp(Zoom * factor, MinZoom, MaxZoom);
            Vector2 after = ViewToMap(viewAnchor);
            Focus += before - after;
            Clamp();
        }

        public void Clamp()
        {
            Focus = new Vector2(Mathf.Clamp(Focus.x, 0f, KingdomMapMath.MapSize), Mathf.Clamp(Focus.y, 0f, KingdomMapMath.MapSize));
        }

        // Map-unit radius that covers a view of the given pixel size (half diagonal).
        public float VisibleRadius(Vector2 viewPixels) => viewPixels.magnitude * 0.5f / PixelsPerUnit;
    }
}
