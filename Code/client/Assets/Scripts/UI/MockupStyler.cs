using UnityEngine;

namespace CrownOfDynasties.UI
{
    // Runs MockupStyle over its subtree a few times a second (see MockupStyle).
    public sealed class MockupStyler : MonoBehaviour
    {
        private float next;

        // A page was just rebuilt: dress it this frame, so it never shows as plain boxes first.
        public void StyleNow() => next = 0;

        private void LateUpdate()
        {
            if (Time.unscaledTime < next) return;
            next = Time.unscaledTime + 0.25f;
            MockupStyle.Apply(transform);
        }
    }
}
