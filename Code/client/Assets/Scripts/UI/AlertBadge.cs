using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace CrownOfDynasties.UI
{
    // §22.4: at most two alert / call-to-action badges show across the HUD at once. A screen marks a
    // badge as wanted; Enforce shows the highest-priority wanted badges up to the budget and hides
    // the rest. Status badges (the chat unread count) are not AlertBadges and do not count.
    public sealed class AlertBadge : MonoBehaviour
    {
        public int Priority;
        public bool Wanted;

        public static AlertBadge On(GameObject badge, int priority)
        {
            var a = badge.GetComponent<AlertBadge>() ?? badge.AddComponent<AlertBadge>();
            a.Priority = priority;
            return a;
        }

        public static void Want(GameObject badge, bool wanted)
        {
            if (badge == null) return;
            var a = badge.GetComponent<AlertBadge>();
            if (a == null) { badge.SetActive(wanted); return; }
            a.Wanted = wanted;
            if (!wanted) badge.SetActive(false);
        }

        // Returns how many alert badges are visible after enforcing the budget.
        public static int Enforce(Transform root, int budget = UITheme.MaxAlertBadges)
        {
            if (root == null) return 0;
            var all = root.GetComponentsInChildren<AlertBadge>(true);
            var shown = all.Where(a => a.Wanted && a.transform.parent != null && a.transform.parent.gameObject.activeInHierarchy)
                .OrderByDescending(a => a.Priority).Take(budget).ToList();
            foreach (var a in all) a.gameObject.SetActive(shown.Contains(a));
            return shown.Count;
        }

        public static int Visible(Transform root) =>
            root == null ? 0 : root.GetComponentsInChildren<AlertBadge>(false).Count(a => a.gameObject.activeInHierarchy);
    }
}
