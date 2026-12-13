using System;
using UnityEditor;
using UnityEngine;

namespace CrownOfDynasties.EditorTools
{
    // Editor only: start the game as a brand-new player (intro, welcome screen, siege...).
    // The game signs in with a device id, so clearing PlayerPrefs alone would sign back in to the
    // same account. This gives the editor a new random device id, so the server sees a new player.
    // The old account stays on the server; it is just no longer used by this editor.
    public static class FreshAccountMenu
    {
        [MenuItem("Tools/Crown of Dynasties/Start Fresh Account (replay intro)")]
        public static void StartFresh()
        {
            if (EditorApplication.isPlaying)
            {
                EditorUtility.DisplayDialog("Start Fresh Account", "Stop Play mode first, then choose this again.", "OK");
                return;
            }
            PlayerPrefs.DeleteKey("cod.authToken");
            PlayerPrefs.DeleteKey("cod.refreshToken");
            PlayerPrefs.DeleteKey("cod.introSeen");
            PlayerPrefs.DeleteKey("cod_terms_accepted");
            PlayerPrefs.SetString("cod.deviceId", "editor-" + Guid.NewGuid().ToString("N"));
            PlayerPrefs.Save();
            Debug.Log("[Crown of Dynasties] Fresh account ready. Press Play to start from the intro.");
            EditorUtility.DisplayDialog("Start Fresh Account", "Done. Press Play to start from the intro as a new player.", "OK");
        }
    }
}
