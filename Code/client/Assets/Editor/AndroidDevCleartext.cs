using System.IO;
using System.Xml;
using UnityEditor;
using UnityEditor.Android;

namespace CrownOfDynasties.EditorTools
{
    // Development builds talk to the local Nakama over plain HTTP (http://<LAN IP>:7350).
    // Android 9+ blocks that unless the manifest opts in, so development builds get
    // android:usesCleartextTraffic="true". Release builds are left untouched (HTTPS only).
    public class AndroidDevCleartext : IPostGenerateGradleAndroidProject
    {
        public int callbackOrder => 100;

        public void OnPostGenerateGradleAndroidProject(string path)
        {
            if (!EditorUserBuildSettings.development) return;

            string manifest = Path.Combine(path, "src", "main", "AndroidManifest.xml");
            if (!File.Exists(manifest)) return;

            const string androidNs = "http://schemas.android.com/apk/res/android";
            var doc = new XmlDocument();
            doc.Load(manifest);
            var app = doc.SelectSingleNode("/manifest/application") as XmlElement;
            if (app == null) return;
            app.SetAttribute("usesCleartextTraffic", androidNs, "true");
            doc.Save(manifest);
        }
    }
}
