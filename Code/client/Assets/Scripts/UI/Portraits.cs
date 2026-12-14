using UnityEngine;

namespace CrownOfDynasties.UI
{
    // Face crops from the hero character sheets (normalised UV rects, square on screen).
    public static class Portraits
    {
        public static bool TryGet(string heroName, out Texture2D texture, out Rect uv)
        {
            texture = null;
            uv = default;
            string art = null;
            switch ((heroName ?? "").Trim().ToLowerInvariant())
            {
                case "pattimura": art = "Art/pattimura-character-sheet"; uv = new Rect(0.648f, 0.79f, 0.125f, 0.1875f); break;
                case "parameswara": art = "Art/parameswara-character-sheet"; uv = new Rect(0.655f, 0.7f, 0.13f, 0.195f); break;
                case "hang tuah": art = "Art/hang-tuah-character-sheet"; uv = new Rect(0.6484f, 0.7402f, 0.1302f, 0.1953f); break;
            }
            if (art == null) return false;
            texture = Resources.Load<Texture2D>(art);
            return texture != null;
        }
    }
}
