using CrownOfDynasties.Core;
using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.Map
{
    // Fade the painted sector into the surrounding procedural map and coastline.
    public sealed class FrontierTerrainImage : RawImage
    {
        public Vector2 MapCenter { get; set; }
        public Vector2 MapSize { get; set; }

        protected override void OnPopulateMesh(VertexHelper mesh)
        {
            mesh.Clear();
            if (texture == null) return;
            var bounds = GetPixelAdjustedRect();
            const int columns = 36;
            const int rows = 22;
            for (int y = 0; y <= rows; y++)
            {
                for (int x = 0; x <= columns; x++)
                {
                    float u = x / (float)columns;
                    float v = y / (float)rows;
                    var mapPosition = MapCenter + Vector2.Scale(new Vector2(u - 0.5f, v - 0.5f), MapSize);
                    float coast = Mathf.Clamp01((288f - Vector2.Distance(mapPosition, KingdomMapMath.Center)) / 10f);
                    float edge = Mathf.Min(Mathf.Min(u, 1f - u), Mathf.Min(v, 1f - v));
                    var tint = color;
                    tint.a *= Mathf.SmoothStep(0, 1, Mathf.Clamp01(edge / 0.12f)) * coast;
                    mesh.AddVert(new Vector3(bounds.xMin + bounds.width * u, bounds.yMin + bounds.height * v), tint, new Vector2(u, v));
                    if (x == 0 || y == 0) continue;
                    int topRight = y * (columns + 1) + x;
                    int topLeft = topRight - 1;
                    int bottomRight = topRight - columns - 1;
                    int bottomLeft = bottomRight - 1;
                    mesh.AddTriangle(bottomLeft, topLeft, topRight);
                    mesh.AddTriangle(topRight, bottomRight, bottomLeft);
                }
            }
        }
    }
}
