using Unity.Notifications;
using UnityEditor;
using UnityEngine;

namespace CrownOfDynasties.EditorTools
{
    // Package 27: the Android side of PhoneNotices — the white status-bar icon, and notices that
    // survive a phone restart. Exact alarms stay off: they need a special Android permission.
    public static class NoticeSetup
    {
        private const string Icon = "Assets/Editor/notice-small.png";

        public static void Apply()
        {
            var importer = (TextureImporter)AssetImporter.GetAtPath(Icon);
            if (!importer.isReadable || importer.textureCompression != TextureImporterCompression.Uncompressed)
            {
                importer.isReadable = true;
                importer.alphaIsTransparency = true;
                importer.mipmapEnabled = false;
                importer.npotScale = TextureImporterNPOTScale.None;
                importer.textureCompression = TextureImporterCompression.Uncompressed;
                importer.SaveAndReimport();
            }
            NotificationSettings.AndroidSettings.RescheduleOnDeviceRestart = true;
            NotificationSettings.AndroidSettings.ClearDrawableResources();
            NotificationSettings.AndroidSettings.AddDrawableResource("notice_small", AssetDatabase.LoadAssetAtPath<Texture2D>(Icon), NotificationIconType.Small);
            AssetDatabase.SaveAssets();
        }
    }
}
