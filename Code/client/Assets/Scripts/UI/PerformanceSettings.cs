using UnityEngine;

namespace CrownOfDynasties.UI
{
    // Packages 27 + 38: the frame-rate preset and texture tier.
    //   Auto  — Low on phones with 3 GB of RAM or less, otherwise High.
    //   Low   — 30 FPS, half-resolution textures (low-RAM tier), no anti-aliasing or shadows.
    //   High  — 60 FPS, full textures.
    // Saved on the device. Apply() runs at start-up and whenever the player changes it.
    public static class PerformanceSettings
    {
        public const string Auto = "auto", Low = "low", High = "high";
        private const string PrefKey = "cod_performance";
        public const int LowRamMb = 3072;

        public static string Preset => PlayerPrefs.GetString(PrefKey, Auto) switch { Low => Low, High => High, _ => Auto };

        public static bool LowRamDevice => SystemInfo.systemMemorySize > 0 && SystemInfo.systemMemorySize <= LowRamMb;

        // The preset in force once Auto is resolved.
        public static string Effective => Preset == Auto ? (LowRamDevice ? Low : High) : Preset;

        public static int TargetFps => Effective == Low ? 30 : 60;

        public static string TextureTier => QualitySettings.globalTextureMipmapLimit > 0 ? "Half (low-RAM)" : "Full";

        public static void Set(string preset)
        {
            PlayerPrefs.SetString(PrefKey, preset == Low || preset == High ? preset : Auto);
            PlayerPrefs.Save();
            Apply();
        }

        public static void Apply()
        {
            bool low = Effective == Low;
            QualitySettings.vSyncCount = 0;
            Application.targetFrameRate = low ? 30 : 60;
            QualitySettings.globalTextureMipmapLimit = low ? 1 : 0;
            QualitySettings.antiAliasing = low ? 0 : QualitySettings.antiAliasing;
            if (low) QualitySettings.shadows = ShadowQuality.Disable;
        }
    }

    // Measures the real frame rate over the last few seconds (shown in Settings for QA).
    public class FpsProbe : MonoBehaviour
    {
        public static FpsProbe Instance { get; private set; }
        public float Fps { get; private set; }
        private float time;
        private int frames;

        private void Awake() => Instance = this;

        private void Update()
        {
            time += Time.unscaledDeltaTime;
            frames++;
            if (time >= 2f)
            {
                Fps = frames / time;
                time = 0;
                frames = 0;
            }
        }
    }
}
