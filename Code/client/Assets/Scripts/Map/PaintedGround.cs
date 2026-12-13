using CrownOfDynasties.Core;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // The kingdom's painted ground: a seamless meadow texture repeated over the whole kingdom disc,
    // with soft colour variation so the repeat is not visible, a warmer tone towards the Imperial ring,
    // and a fade into the coastline.
    public sealed class PaintedGround : RawImage
    {
        public float Radius { get; set; } = 288f;
        public Vector2 TileUnits { get; set; } = new Vector2(24f, 17.5f);

        protected override void OnPopulateMesh(VertexHelper mesh)
        {
            mesh.Clear();
            if (texture == null) return;
            var bounds = GetPixelAdjustedRect();
            const int n = 72;
            Vector2 c = KingdomMapMath.Center;
            for (int y = 0; y <= n; y++)
            {
                for (int x = 0; x <= n; x++)
                {
                    float u = x / (float)n, v = y / (float)n;
                    var p = c + new Vector2(u - 0.5f, v - 0.5f) * (Radius * 2f);
                    float rad = Vector2.Distance(p, c);
                    var tint = Tint(p, rad);
                    tint.a = Mathf.Clamp01((Radius - rad) / 9f);
                    var uv = new Vector2(p.x / TileUnits.x, p.y / TileUnits.y);
                    mesh.AddVert(new Vector3(bounds.xMin + bounds.width * u, bounds.yMin + bounds.height * v), tint, uv);
                    if (x == 0 || y == 0) continue;
                    int tr = y * (n + 1) + x, tl = tr - 1, br = tr - n - 1, bl = br - 1;
                    mesh.AddTriangle(bl, tl, tr);
                    mesh.AddTriangle(tr, br, bl);
                }
            }
        }

        private static Color Tint(Vector2 p, float rad)
        {
            // Broad, slow patches of lusher and drier grass.
            float lush = Mathf.PerlinNoise(p.x * 0.021f + 3.1f, p.y * 0.021f + 7.7f);
            float dry = Mathf.PerlinNoise(p.x * 0.047f + 11f, p.y * 0.047f + 2f);
            var col = Color.Lerp(new Color(0.8f, 0.92f, 0.78f), new Color(1.06f, 1.04f, 0.9f), lush);
            col = Color.Lerp(col, new Color(1.08f, 1.0f, 0.78f), Mathf.SmoothStep(0.55f, 0.8f, dry) * 0.6f);
            // Guild Zones a deeper green, the Imperial ring golden and well kept.
            float guild = Mathf.SmoothStep(186f, 176f, rad) * Mathf.SmoothStep(86f, 96f, rad);
            float imperial = Mathf.SmoothStep(96f, 86f, rad);
            col = Color.Lerp(col, col * new Color(0.86f, 0.96f, 0.86f), guild);
            col = Color.Lerp(col, col * new Color(1.08f, 1.02f, 0.84f), imperial);
            col.a = 1f;
            return col;
        }
    }
}
