#if UNITY_EDITOR
using CrownOfDynasties.Game;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace CrownOfDynasties.EditorTools
{
    // Builds Assets/Scenes/FirstPlayable.unity: a camera and one GameFlow object. All UI is created
    // at runtime, so the scene stays reproducible from a clean checkout.
    // Batch: Unity -batchmode -projectPath Code/client -executeMethod CrownOfDynasties.EditorTools.FirstPlayableSceneBuilder.Build -quit
    public static class FirstPlayableSceneBuilder
    {
        public const string ScenePath = "Assets/Scenes/FirstPlayable.unity";

        [MenuItem("Tools/Crown of Dynasties/Build First Playable Scene")]
        public static void Build()
        {
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var camGo = new GameObject("Main Camera");
            var cam = camGo.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = new Color(0.07f, 0.08f, 0.11f);
            cam.orthographic = true;
            camGo.tag = "MainCamera";

            new GameObject("CrownOfDynasties").AddComponent<GameFlow>();

            System.IO.Directory.CreateDirectory("Assets/Scenes");
            EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
            AssetDatabase.SaveAssets();
            Debug.Log($"[CrownOfDynasties] Saved {ScenePath} and set it as the only build scene.");
        }
    }
}
#endif
