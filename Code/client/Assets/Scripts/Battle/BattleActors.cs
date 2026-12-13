using System.Collections.Generic;
using CrownOfDynasties.UI;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.UI;

namespace CrownOfDynasties.Battle
{
    // Original low-poly stand-ins rendered into the painted field. World positions are derived
    // from the UI field projection so combat, targeting, and health bars use the same coordinates.
    internal sealed class BattleActors : MonoBehaviour
    {
        internal enum Role { Pattimura, Parameswara, Guard, Courier, Rebel, Shield, Raider, Boss }

        internal sealed class Actor
        {
            internal Transform Root;
            internal readonly List<(Transform body, Transform leftArm, Transform rightArm, Transform leftLeg, Transform rightLeg)> Figures = new();
            internal Vector2 LastPosition, UltimateFacing;
            internal float AttackAt = -100f, HitAt = -100f, DefeatAt = -1f, UltimateAt = -100f, SpawnAt;
            internal bool Placed;
            internal Role Kind;
        }

        private const int ActorLayer = 31;
        private readonly Dictionary<Color, Material> materials = new();
        private Mesh cuirass, coatSkirt, headwrap, helm, blade, shield;
        private Camera actorCamera;
        private RenderTexture surface;
        private Transform stage;
        private RectTransform field;
        private float halfWidth;
        private Shader shader;
        private static readonly Plane Ground = new Plane(Vector3.up, new Vector3(0, 10000, 0));

        internal static BattleActors Create(RectTransform field)
        {
            var shader = Resources.Load<Shader>("Shaders/BattleActor");
            if (shader == null || !shader.isSupported || SystemInfo.graphicsDeviceType == GraphicsDeviceType.Null) return null;
            var ui = UIKit.Rect(field, "Animated units");
            UIKit.Stretch(ui);
            var actors = ui.gameObject.AddComponent<BattleActors>();
            actors.shader = shader;
            actors.field = field;
            actors.Initialize(ui.gameObject.AddComponent<RawImage>());
            return actors;
        }

        private void Initialize(RawImage image)
        {
            stage = new GameObject("Battle actor stage").transform;
            stage.position = new Vector3(0, 10000, 0);
            var cameraObject = new GameObject("Battle actor camera", typeof(Camera));
            cameraObject.transform.SetParent(stage, false);
            cameraObject.transform.localPosition = new Vector3(0, 15, -11);
            cameraObject.transform.localRotation = Quaternion.Euler(54, 0, 0);
            actorCamera = cameraObject.GetComponent<Camera>();
            actorCamera.orthographic = true;
            actorCamera.orthographicSize = 4.9f;
            actorCamera.nearClipPlane = 1;
            actorCamera.farClipPlane = 35;
            actorCamera.clearFlags = CameraClearFlags.SolidColor;
            actorCamera.backgroundColor = Color.clear;
            actorCamera.cullingMask = 1 << ActorLayer;
            actorCamera.allowHDR = false;
            actorCamera.allowMSAA = false;
            float aspect = Mathf.Max(1f, field.rect.width / Mathf.Max(1f, field.rect.height));
            surface = new RenderTexture(1280, Mathf.RoundToInt(1280 / aspect), 24, RenderTextureFormat.ARGB32)
            {
                name = "Battle actor compositing surface"
            };
            actorCamera.targetTexture = surface;
            halfWidth = actorCamera.orthographicSize * surface.width / surface.height;
            actorCamera.projectionMatrix = Matrix4x4.Ortho(-halfWidth, halfWidth,
                -actorCamera.orthographicSize, actorCamera.orthographicSize, actorCamera.nearClipPlane, actorCamera.farClipPlane);
            image.texture = surface;
            image.raycastTarget = false;

        }

        internal Actor Add(Role role)
        {
            var actor = new Actor { Kind = role, Root = Joint(stage, role.ToString(), Vector3.zero), SpawnAt = Time.unscaledTime };
            int count = role == Role.Guard ? 3 : 1;
            float scale = role == Role.Boss ? 1.36f : role <= Role.Parameswara ? 1.06f : role == Role.Guard ? 0.66f : 0.83f;
            for (int i = 0; i < count; i++)
            {
                var figure = Joint(actor.Root, "Figure", count == 1 ? Vector3.zero : new Vector3((i - 1) * 0.38f, 0, i == 1 ? 0.24f : -0.08f));
                figure.localScale = Vector3.one * scale;
                Part(figure, "Contact shadow", PrimitiveType.Sphere, new Vector3(0, 0.01f, 0), new Vector3(0.54f, 0.025f, 0.38f), new Color(0.12f, 0.10f, 0.055f));
                CreateFigure(actor, figure, role);
            }
            return actor;
        }

        private void CreateFigure(Actor actor, Transform figure, Role role)
        {
            Color brass = new Color(0.93f, 0.66f, 0.28f);
            Color steel = new Color(0.62f, 0.67f, 0.70f);
            Color skin = new Color(0.65f, 0.39f, 0.25f);
            Color cloth = role switch
            {
                Role.Pattimura => new Color(0.65f, 0.12f, 0.10f),
                Role.Parameswara => new Color(0.19f, 0.28f, 0.66f),
                Role.Guard => new Color(0.13f, 0.43f, 0.61f),
                Role.Courier => new Color(0.15f, 0.72f, 0.57f),
                Role.Boss => new Color(0.35f, 0.09f, 0.12f),
                _ => new Color(0.62f, 0.28f, 0.16f)
            };
            var body = Joint(figure, "Body", Vector3.zero);
            var leather = new Color(.23f, .15f, .12f);
            bool commander = role is Role.Parameswara or Role.Boss;
            bool armored = role is Role.Guard or Role.Shield or Role.Boss or Role.Pattimura;
            cuirass ??= Profile("Fitted cuirass", 10, new Vector3(-.5f, .74f, .86f), new Vector3(-.24f, .78f, .9f),
                new Vector3(.24f, 1f, 1f), new Vector3(.39f, .96f, .85f), new Vector3(.5f, .54f, .65f));
            coatSkirt ??= Profile("Layered coat skirt", 10, new Vector3(-.5f, 1f, .89f), new Vector3(-.3f, .94f, .93f),
                new Vector3(.37f, .74f, 1f), new Vector3(.5f, .73f, .93f));
            MeshPart(body, "Torso", cuirass, new Vector3(0, .67f, 0), new Vector3(.45f, .42f, .29f), armored ? leather : cloth);
            MeshPart(body, "Coat tails", coatSkirt, new Vector3(0, .39f, 0), new Vector3(.44f, .28f, .32f), cloth);
            MeshPart(body, "Sash", coatSkirt, new Vector3(0, .54f, 0), new Vector3(.38f, .085f, .33f), role == Role.Pattimura ? cloth : brass);
            Part(body, "Head", PrimitiveType.Sphere, new Vector3(0, .99f, .025f), new Vector3(.23f, .27f, .23f), skin);
            Part(body, "Hair", PrimitiveType.Sphere, new Vector3(0, 1.03f, -.035f), new Vector3(.23f, .24f, .23f), leather);
            headwrap ??= Profile("Wrapped fabric", 10, new Vector3(-.5f, .80f, .83f), new Vector3(-.25f, 1, 1),
                new Vector3(.23f, .97f, .92f), new Vector3(.5f, .66f, .64f));
            helm ??= Profile("Riveted helmet", 10, new Vector3(-.5f, 1, 1), new Vector3(-.15f, .88f, .94f),
                new Vector3(.24f, .64f, .68f), new Vector3(.5f, .10f, .15f));
            MeshPart(body, "Headwear", armored && role != Role.Pattimura || commander ? helm : headwrap,
                new Vector3(0, 1.08f, -.01f), new Vector3(.28f, commander ? .25f : .14f, .29f),
                commander || role == Role.Guard || role == Role.Shield ? brass : cloth);
            if (role == Role.Parameswara || role == Role.Boss)
            {
                MeshPart(body, "Mantle", coatSkirt, new Vector3(0, .50f, -.14f), new Vector3(.49f, .66f, .12f), cloth);
                MeshPart(body, "Crest", helm, new Vector3(0, 1.22f, 0), new Vector3(.08f, .18f, .12f), brass);
            }
            var leftArm = Joint(body, "Left arm", new Vector3(-0.23f, 0.78f, 0));
            var rightArm = Joint(body, "Right arm", new Vector3(0.23f, 0.78f, 0));
            var leftLeg = Joint(body, "Left leg", new Vector3(-0.105f, 0.42f, 0));
            var rightLeg = Joint(body, "Right leg", new Vector3(0.105f, 0.42f, 0));
            foreach (var arm in new[] { leftArm, rightArm })
            {
                MeshPart(arm, "Tapered sleeve", cuirass, new Vector3(0, -.14f, 0), new Vector3(.14f, .32f, .16f), cloth);
                if (armored || commander)
                    MeshPart(arm, "Shoulder plate", helm, new Vector3(0, -.03f, 0), new Vector3(.24f, .14f, .23f), brass);
            }
            foreach (var leg in new[] { leftLeg, rightLeg })
                Part(leg, "Boot", PrimitiveType.Capsule, new Vector3(0, -0.21f, 0), new Vector3(0.14f, 0.21f, 0.15f), new Color(0.18f, 0.14f, 0.12f));
            if (role is Role.Guard or Role.Shield or Role.Pattimura)
            {
                shield ??= Profile("Shield board", 6, new Vector3(-.5f, .10f, .55f), new Vector3(-.10f, .95f, .9f),
                    new Vector3(.27f, 1f, 1f), new Vector3(.5f, .57f, .66f));
                var rim = MeshPart(leftArm, "Shield", shield, new Vector3(0, -.13f, .16f), new Vector3(.33f, .53f, .11f), brass);
                MeshPart(rim, "Shield inlay", shield, new Vector3(0, 0, .29f), new Vector3(.76f, .79f, .7f), leather);
            }
            if (role == Role.Courier)
                Part(body, "Satchel", PrimitiveType.Cube, new Vector3(0.19f, 0.52f, 0.14f), new Vector3(0.24f, 0.25f, 0.15f), brass);
            else
            {
                blade ??= Profile("Tapered blade", 4, new Vector3(-.5f, .7f, .6f), new Vector3(-.33f, 1f, 1f),
                    new Vector3(.28f, .7f, .65f), new Vector3(.5f, .02f, .02f));
                float length = role is Role.Guard or Role.Rebel ? .72f : .55f;
                var sword = MeshPart(rightArm, "Blade", blade, new Vector3(0, -.29f, length * .51f),
                    new Vector3(role == Role.Boss ? .16f : .09f, length, .035f), steel);
                sword.localRotation = Quaternion.Euler(90, 0, role == Role.Pattimura ? -10 : 0);
                Part(rightArm, "Guard", PrimitiveType.Cube, new Vector3(0, -.29f, .10f), new Vector3(.17f, .04f, .04f), brass);
            }
            actor.Figures.Add((body, leftArm, rightArm, leftLeg, rightLeg));
        }

        private Ray FieldRay(Vector2 at)
        {
            float x = at.x / Mathf.Max(1, field.rect.width) + 0.5f;
            float y = at.y / Mathf.Max(1, field.rect.height) + 0.5f;
            var cameraTransform = actorCamera.transform;
            var origin = cameraTransform.TransformPoint(new Vector3((2f * x - 1f) * halfWidth,
                (2f * y - 1f) * actorCamera.orthographicSize, 0));
            return new Ray(origin, cameraTransform.forward);
        }

        internal void Pose(Actor actor, Vector2 at, bool fighting = false, bool alive = true,
            Vector2? aimFacing = null)
        {
            float now = Time.unscaledTime;
            var ray = FieldRay(at);
            bool moving = actor.Placed && (at - actor.LastPosition).sqrMagnitude > 0.03f;
            if (Ground.Raycast(ray, out float distance))
            {
                Vector3 goal = ray.GetPoint(distance);
                bool movesBetweenPosts = actor.Kind <= Role.Parameswara && actor.Placed;
                actor.Root.position = movesBetweenPosts
                    ? Vector3.MoveTowards(actor.Root.position, goal, 18f * Time.unscaledDeltaTime)
                    : goal;
                moving |= movesBetweenPosts && (actor.Root.position - goal).sqrMagnitude > 0.01f;
            }
            actor.LastPosition = at;
            actor.Placed = true;
            float castElapsed = now - actor.UltimateAt;
            bool casting = castElapsed < .48f;
            Vector2? facing = casting ? actor.UltimateFacing : aimFacing;
            float yaw = actor.Kind >= Role.Rebel ? -63 : 60;
            if (facing.HasValue)
            {
                Ray facingRay = FieldRay(facing.Value);
                if (Ground.Raycast(facingRay, out float facingDistance))
                {
                    Vector3 heading = facingRay.GetPoint(facingDistance) - actor.Root.position;
                    if (heading.sqrMagnitude > .001f)
                        yaw = Mathf.Atan2(heading.x, heading.z) * Mathf.Rad2Deg;
                }
            }
            actor.Root.localRotation = Quaternion.Euler(0, yaw, 0);
            if (!alive && actor.DefeatAt < 0) actor.DefeatAt = now;
            float fall = actor.DefeatAt >= 0 ? Mathf.Clamp01((now - actor.DefeatAt) / 0.35f) : 0;
            if (actor.Kind == Role.Boss)
                actor.Root.localScale = Vector3.one * Mathf.Lerp(0.7f, 1f, Mathf.Clamp01((now - actor.SpawnAt) / 0.35f));
            if (fall >= 1f) { actor.Root.gameObject.SetActive(false); return; }
            for (int i = 0; i < actor.Figures.Count; i++)
            {
                var (body, leftArm, rightArm, leftLeg, rightLeg) = actor.Figures[i];
                float cycle = now * 12f + i * 0.33f;
                float gait = moving ? Mathf.Sin(cycle) : 0;
                float attack = Mathf.Clamp01(1f - (now - actor.AttackAt) / 0.27f);
                if (fighting) attack = Mathf.Max(attack, Mathf.Pow(0.5f + 0.5f * Mathf.Sin(cycle), 5f) * 0.65f);
                float hit = Mathf.Clamp01(1f - (now - actor.HitAt) / 0.2f);
                body.localPosition = Vector3.up * (Mathf.Abs(gait) * 0.06f + (fighting ? -0.045f : Mathf.Sin(now * 3f + i) * 0.02f));
                body.localRotation = Quaternion.Euler(-hit * 16 + fall * 83, 0, 0);
                leftArm.localRotation = Quaternion.Euler(gait * 24, 0, -15);
                rightArm.localRotation = Quaternion.Euler(-gait * 24 - attack * 90, 0, 15);
                if (casting || aimFacing.HasValue)
                {
                    bool slash = actor.Kind == Role.Pattimura;
                    float followThrough = casting ? 1f - Mathf.SmoothStep(0, 1, castElapsed / .48f) : 0f;
                    float pitch = casting ? (slash ? -46 : -119) * followThrough : slash ? -133 : -157;
                    float twist = casting ? (slash ? 46 : -13) * followThrough : slash ? -47 : -8;
                    body.localRotation = Quaternion.Euler(slash ? 14 * followThrough : -4, twist, 0);
                    leftArm.localRotation = Quaternion.Euler(slash ? -44 : -71, 0, -19);
                    rightArm.localRotation = Quaternion.Euler(pitch, twist, slash ? -26 : 14);
                }
                leftLeg.localRotation = Quaternion.Euler(-gait * 32, 0, 0);
                rightLeg.localRotation = Quaternion.Euler(gait * 32, 0, 0);
            }
        }

        private static Transform Joint(Transform parent, string name, Vector3 position)
        {
            var joint = new GameObject(name).transform;
            joint.gameObject.layer = ActorLayer;
            joint.SetParent(parent, false);
            joint.localPosition = position;
            return joint;
        }

        private void Part(Transform parent, string name, PrimitiveType shape, Vector3 position, Vector3 scale, Color color)
        {
            var part = GameObject.CreatePrimitive(shape);
            part.name = name;
            part.layer = ActorLayer;
            part.transform.SetParent(parent, false);
            part.transform.localPosition = position;
            part.transform.localScale = scale;
            Destroy(part.GetComponent<Collider>());
            DressRenderer(part.GetComponent<MeshRenderer>(), color);
        }

        private Transform MeshPart(Transform parent, string name, Mesh mesh, Vector3 position, Vector3 scale, Color color)
        {
            var part = Joint(parent, name, position);
            part.localScale = scale;
            part.gameObject.AddComponent<MeshFilter>().sharedMesh = mesh;
            DressRenderer(part.gameObject.AddComponent<MeshRenderer>(), color);
            return part;
        }

        // A ring stores height, width and depth. End caps close each shared silhouette.
        private static Mesh Profile(string name, int sides, params Vector3[] rings)
        {
            var vertices = new Vector3[rings.Length * sides];
            var faces = new List<int>();
            for (int ring = 0; ring < rings.Length; ring++)
            {
                Vector3 r = rings[ring];
                for (int side = 0; side < sides; side++)
                {
                    float angle = (side + .5f) * 2f * Mathf.PI / sides;
                    int i = ring * sides + side;
                    vertices[i] = new Vector3(Mathf.Cos(angle) * r.y * .5f, r.x, Mathf.Sin(angle) * r.z * .5f);
                    if (ring == 0) continue;
                    int next = ring * sides + (side + 1) % sides;
                    faces.AddRange(new[] { i - sides, i, next, i - sides, next, next - sides });
                }
            }

            int top = vertices.Length - sides;
            for (int i = 1; i < sides - 1; i++) faces.AddRange(new[] { 0, i, i + 1, top, top + i + 1, top + i });
            var mesh = new Mesh { name = name, vertices = vertices, triangles = faces.ToArray() };
            mesh.RecalculateNormals();
            return mesh;
        }

        private void DressRenderer(MeshRenderer renderer, Color color)
        {
            if (!materials.TryGetValue(color, out var material))
            {
                material = new Material(shader) { color = color };
                materials.Add(color, material);
            }
            renderer.sharedMaterial = material;
            renderer.shadowCastingMode = ShadowCastingMode.Off;
            renderer.receiveShadows = false;
        }

        private void OnDestroy()
        {
            if (actorCamera != null) actorCamera.targetTexture = null;
            if (surface != null) { surface.Release(); Destroy(surface); }
            if (stage != null) Destroy(stage.gameObject);
            foreach (var material in materials.Values) Destroy(material);
            foreach (var mesh in new[] { cuirass, coatSkirt, headwrap, helm, blade, shield })
                if (mesh != null) Destroy(mesh);
        }
    }
}
