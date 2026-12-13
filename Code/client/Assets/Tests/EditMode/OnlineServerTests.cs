using CrownOfDynasties.Networking;
using NUnit.Framework;
using UnityEngine;

namespace CrownOfDynasties.Tests
{
    public class OnlineServerTests
    {
        [Test]
        public void TheProjectItselfUsesTheLocalServer()
        {
            // AndroidBuild.BuildOnlineApk fills the file only for its own build and must empty it again.
            var file = Resources.Load<TextAsset>("online-server");
            Assert.IsNotNull(file);
            var go = new GameObject("net");
            try { Assert.IsFalse(go.AddComponent<CrownOfDynastiesClient>().UseOnlineServer(file.text)); }
            finally { Object.DestroyImmediate(go); }
        }

        [Test]
        public void AnOnlineBuildKeepsItsOwnAddress()
        {
            var go = new GameObject("net");
            try
            {
                var net = go.AddComponent<CrownOfDynastiesClient>();
                Assert.IsTrue(net.UseOnlineServer("{\"host\":\"game.example.com\",\"port\":443,\"key\":\"k\"}"));
                Assert.IsTrue(net.IsOnlineBuild);
                Assert.AreEqual("game.example.com", net.Host);
                Assert.AreEqual(443, net.Port);
            }
            finally { Object.DestroyImmediate(go); }
        }
    }
}
