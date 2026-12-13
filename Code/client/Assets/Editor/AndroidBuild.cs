using System.IO;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace CrownOfDynasties.EditorTools
{
    // Batch mode:
    //   Unity -batchmode -quit -projectPath Code/client -buildTarget Android \
    //         -executeMethod CrownOfDynasties.EditorTools.AndroidBuild.BuildDevelopmentApk
    // Output: Code/client/Builds/Android/CrownOfDynasties-dev.apk
    public static class AndroidBuild
    {
        private const string ScenePath = "Assets/Scenes/FirstPlayable.unity";

        private const string OnlineFile = "Assets/Resources/online-server.json";
        private const string LocalServer = "{\"host\":\"\",\"port\":443,\"key\":\"\"}\n";

        // The APK for testers outside this Wi-Fi: HTTPS only, not a development build. Batch mode, with
        // COD_ONLINE_HOST (and COD_ONLINE_PORT) and COD_ONLINE_KEY (SERVER_KEY in the server's .env) set.
        // It carries Unity's debug signature; a store build needs the owner's own key.
        public static void BuildOnlineApk()
        {
            string host = System.Environment.GetEnvironmentVariable("COD_ONLINE_HOST");
            string key = System.Environment.GetEnvironmentVariable("COD_ONLINE_KEY");
            string port = System.Environment.GetEnvironmentVariable("COD_ONLINE_PORT") ?? "443";
            if (string.IsNullOrEmpty(host) || string.IsNullOrEmpty(key)) throw new BuildFailedException("Set COD_ONLINE_HOST and COD_ONLINE_KEY.");
            try
            {
                File.WriteAllText(OnlineFile, $"{{\"host\":\"{host}\",\"port\":{int.Parse(port)},\"key\":\"{key}\"}}\n");
                AssetDatabase.ImportAsset(OnlineFile, ImportAssetOptions.ForceUpdate);
                Build(false, "Builds/Android/CrownOfDynasties-online.apk");
            }
            finally { File.WriteAllText(OnlineFile, LocalServer); }
        }

        [MenuItem("Tools/Crown of Dynasties/Build Android Development APK")]
        public static void BuildDevelopmentApk() => Build(true, "Builds/Android/CrownOfDynasties-dev.apk");

        private static void Build(bool development, string output)
        {
            if (!File.Exists(ScenePath)) FirstPlayableSceneBuilder.Build();

            EditorUserBuildSettings.SwitchActiveBuildTarget(BuildTargetGroup.Android, BuildTarget.Android);
            EditorUserBuildSettings.buildAppBundle = false;
            EditorUserBuildSettings.development = development; // AndroidDevCleartext keys off this
            PlayerSettings.SetScriptingBackend(UnityEditor.Build.NamedBuildTarget.Android, ScriptingImplementation.IL2CPP);
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel26;
            // Development builds talk to the local Nakama over plain HTTP.
            PlayerSettings.insecureHttpOption = InsecureHttpOption.DevelopmentOnly;

            NoticeSetup.Apply();

            Directory.CreateDirectory("Builds/Android");
            var options = new BuildPlayerOptions
            {
                scenes = new[] { ScenePath },
                locationPathName = output,
                target = BuildTarget.Android,
                options = development ? BuildOptions.Development : BuildOptions.None
            };
            BuildReport report = BuildPipeline.BuildPlayer(options);
            var s = report.summary;
            Debug.Log($"[CrownOfDynasties] Android build {s.result}: {s.outputPath} ({s.totalSize / (1024 * 1024)} MB, {s.totalErrors} errors, {s.totalTime.TotalSeconds:F0}s)");
            if (Application.isBatchMode && s.result != BuildResult.Succeeded) EditorApplication.Exit(1);
            if (s.result == BuildResult.Succeeded && !CheckInstallBudget(report)) EditorApplication.Exit(1);
        }

        // Package 38: the initial install must stay under 1 GB. Logs the size against the budget and the
        // ten largest assets, and fails a batch build that goes over.
        public const long InstallBudgetBytes = 1024L * 1024 * 1024;

        public static bool CheckInstallBudget(BuildReport report)
        {
            long size = File.Exists(report.summary.outputPath) ? new FileInfo(report.summary.outputPath).Length : (long)report.summary.totalSize;
            var assets = new System.Collections.Generic.List<(string path, ulong bytes)>();
            foreach (var packed in report.packedAssets)
                foreach (var info in packed.contents) assets.Add((info.sourceAssetPath, info.packedSize));
            assets.Sort((a, b) => b.bytes.CompareTo(a.bytes));
            var lines = new System.Text.StringBuilder();
            lines.AppendLine($"[CrownOfDynasties] Install size {size / (1024 * 1024)} MB of the {InstallBudgetBytes / (1024 * 1024)} MB budget ({100.0 * size / InstallBudgetBytes:F1}%).");
            for (int i = 0; i < assets.Count && i < 10; i++) lines.AppendLine($"  {assets[i].bytes / 1024:N0} KB  {assets[i].path}");
            File.WriteAllText(Path.Combine(Path.GetDirectoryName(report.summary.outputPath) ?? ".", "size-report.txt"), lines.ToString());
            Debug.Log(lines.ToString());
            if (size <= InstallBudgetBytes) return true;
            Debug.LogError("[CrownOfDynasties] The build is over the 1 GB install budget.");
            return !Application.isBatchMode;
        }
    }
}
