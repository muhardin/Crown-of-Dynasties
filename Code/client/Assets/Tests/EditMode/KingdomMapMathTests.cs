using CrownOfDynasties.Core;
using NUnit.Framework;
using UnityEngine;

namespace CrownOfDynasties.Tests
{
    public class KingdomMapMathTests
    {
        [Test]
        public void RingsMatchTheServer()
        {
            Assert.AreEqual(0, KingdomMapMath.RingOf(new Vector2(300, 300)));
            Assert.AreEqual(1, KingdomMapMath.RingOf(new Vector2(360, 300)));
            Assert.AreEqual(2, KingdomMapMath.RingOf(new Vector2(300, 440)));
            Assert.AreEqual(3, KingdomMapMath.RingOf(new Vector2(300, 540)));
            Assert.AreEqual(-1, KingdomMapMath.RingOf(new Vector2(5, 5)));
            Assert.AreEqual("Imperial Ring", KingdomMapMath.RingName(new Vector2(360, 300)));
            Assert.AreEqual("Sea", KingdomMapMath.RingName(new Vector2(0, 0)));
        }

        [Test]
        public void MarchMovesAlongItsRouteAndBack()
        {
            var path = new[] { new Vector2(0, 0), new Vector2(10, 0), new Vector2(10, 10) }; // length 20
            // depart 100, arrive 120, gather until 150, return 150..170
            Assert.AreEqual(new Vector2(0, 0), KingdomMapMath.MarchPosition(path, 100, 100, 120, 150, 150, 1f, 170, false));
            Assert.AreEqual(new Vector2(10, 0), KingdomMapMath.MarchPosition(path, 110, 100, 120, 150, 150, 1f, 170, false));
            Assert.AreEqual(new Vector2(10, 5), KingdomMapMath.MarchPosition(path, 115, 100, 120, 150, 150, 1f, 170, false));
            Assert.AreEqual(new Vector2(10, 10), KingdomMapMath.MarchPosition(path, 130, 100, 120, 150, 150, 1f, 170, false), "gathering at the tile");
            Assert.AreEqual(new Vector2(10, 0), KingdomMapMath.MarchPosition(path, 160, 100, 120, 150, 150, 1f, 170, false), "halfway home");
            Assert.AreEqual(KingdomMapMath.MarchPhase.Done, KingdomMapMath.PhaseAt(170, 120, 150, 170, false));
        }

        [Test]
        public void RecalledOutboundMarchReturnsFromWhereItWas()
        {
            var path = new[] { new Vector2(0, 0), new Vector2(20, 0) };
            // recalled at t=110 at 50% of the way: returns from progress 0.5 over 10 s
            Assert.AreEqual(KingdomMapMath.MarchPhase.Returning, KingdomMapMath.PhaseAt(112, 110, 110, 120, true));
            Assert.AreEqual(new Vector2(10, 0), KingdomMapMath.MarchPosition(path, 110, 100, 110, 110, 110, 0.5f, 120, true));
            Assert.AreEqual(new Vector2(5, 0), KingdomMapMath.MarchPosition(path, 115, 100, 110, 110, 110, 0.5f, 120, true));
        }

        [Test]
        public void CameraConvertsBothWaysAndZoomsAroundTheFinger()
        {
            var cam = new MapCamera { Focus = new Vector2(300, 300), Zoom = 1f };
            Vector2 p = new Vector2(310, 295);
            Assert.That(Vector2.Distance(cam.ViewToMap(cam.MapToView(p)), p), Is.LessThan(1e-4f));
            Vector2 anchor = new Vector2(200, -100);
            Vector2 under = cam.ViewToMap(anchor);
            cam.ZoomAround(1.7f, anchor);
            Assert.That(Vector2.Distance(cam.ViewToMap(anchor), under), Is.LessThan(1e-3f), "point under the finger stays put");
            cam.ZoomAround(100f, Vector2.zero);
            Assert.AreEqual(MapCamera.MaxZoom, cam.Zoom);
            cam.PanByPixels(new Vector2(1e7f, 1e7f));
            Assert.AreEqual(Vector2.zero, cam.Focus, "panning is clamped to the map");
        }

        [Test]
        public void CoordinateLinksParse()
        {
            Assert.IsTrue(KingdomMapMath.TryParseCoords("#1 X:450 Y:612".Replace("612", "512"), out var a));
            Assert.AreEqual(new Vector2(450, 512), a);
            Assert.IsTrue(KingdomMapMath.TryParseCoords("120, 80", out var b));
            Assert.AreEqual(new Vector2(120, 80), b);
            Assert.IsTrue(KingdomMapMath.TryParseCoords("x:7 y:9", out var c));
            Assert.AreEqual(new Vector2(7, 9), c);
            Assert.IsFalse(KingdomMapMath.TryParseCoords("X:700 Y:10", out _));
            Assert.IsFalse(KingdomMapMath.TryParseCoords("hello", out _));
            Assert.AreEqual("#1 X:450 Y:512", KingdomMapMath.FormatCoords(new Vector2(450.2f, 511.6f)));
            Assert.AreEqual("#3 X:450 Y:512", KingdomMapMath.FormatCoords(new Vector2(450.2f, 511.6f), 3));
            Assert.IsTrue(KingdomMapMath.TryParseCoords("#12 X:450 Y:512", out var k12));
            Assert.AreEqual(new Vector2(450, 512), k12);
            Assert.AreEqual("1:01:05", KingdomMapMath.FormatDuration(3665));
            Assert.AreEqual("0:42", KingdomMapMath.FormatDuration(42));
        }
    }
}
