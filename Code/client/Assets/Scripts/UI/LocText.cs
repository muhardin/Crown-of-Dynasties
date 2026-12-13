using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.UI
{
    // Remembers the English text a UIKit label was given, so a language switch can relabel it.
    public class LocText : MonoBehaviour
    {
        public string English;

        public static void Remember(Text t, string english)
        {
            if (t == null) return;
            var k = t.GetComponent<LocText>() ?? t.gameObject.AddComponent<LocText>();
            k.English = english;
        }

        // Relabels every live UIKit label for the current language.
        public static void RelabelAll()
        {
            foreach (var k in Object.FindObjectsByType<LocText>(FindObjectsInactive.Include))
            {
                var t = k.GetComponent<Text>();
                if (t == null || k.English == null) continue;
                t.text = Loc.T(k.English);
                if (t.GetComponentInParent<PhonePage>(true) == null) continue;
                t.text = PhonePage.Readable(t.text);
                // The button was sized for the other language: a longer word shrinks to fit.
                if (!t.resizeTextForBestFit && t.GetComponentInParent<Button>(true) != null && t.preferredWidth > t.rectTransform.rect.width)
                {
                    t.resizeTextMaxSize = t.fontSize;
                    t.resizeTextMinSize = 16;
                    t.resizeTextForBestFit = true;
                }
            }
        }
    }
}
