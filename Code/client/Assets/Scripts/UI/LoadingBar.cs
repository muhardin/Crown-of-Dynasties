using UnityEngine;
using UnityEngine.UI;

namespace CrownOfDynasties.UI
{
    // The splash screen's loading bar. Startup steps set a target (SetStep); the bar glides toward
    // it and creeps slowly toward the step's ceiling while a step is still running, so it never
    // looks frozen but never claims more than has really happened.
    public sealed class LoadingBar : MonoBehaviour
    {
        public Image Fill;
        public RectTransform Tip;
        public Text Percent;
        public Text Status;
        public Text Title;

        public float Shown { get; private set; }
        public float Target { get; private set; }
        private float ceiling;
        private float dots;

        public void SetStep(float target, float stepCeiling, string status)
        {
            Target = Mathf.Max(Target, Mathf.Clamp01(target));
            ceiling = Mathf.Max(Target, Mathf.Clamp01(stepCeiling));
            if (Status != null && status != null) Status.text = status.ToUpperInvariant();
        }

        public bool Done => Shown >= 0.999f;

        private void Update()
        {
            float dt = Time.unscaledDeltaTime;
            if (Target < ceiling) Target = Mathf.Min(ceiling, Target + dt * 0.05f);
            Shown = Mathf.MoveTowards(Shown, Target, dt * (Target >= 1f ? 1.6f : 0.9f));
            if (Fill != null) Fill.fillAmount = Shown;
            if (Tip != null)
            {
                Tip.anchorMin = Tip.anchorMax = new Vector2(Shown, 0.5f);
                Tip.gameObject.SetActive(Shown > 0.01f && Shown < 0.995f);
            }
            if (Percent != null) Percent.text = Mathf.FloorToInt(Shown * 100f) + "%";
            dots += dt * 2.2f;
            int n = 1 + (int)dots % 3;
            if (Title != null) Title.text = "LOADING" + new string('.', n) + new string(' ', 3 - n);
        }
    }
}
