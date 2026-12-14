using System.Collections.Generic;
using UnityEngine;
using CrownOfDynasties.Models;
using CrownOfDynasties.Networking;

namespace CrownOfDynasties.WorldMap
{
    public class WorldMapController : MonoBehaviour
    {
        [SerializeField] private CrownOfDynastiesClient nakamaClient;
        [SerializeField] private float tileSpacing = 3.2f;

        private GameObject cityRoot;
        private GameObject mapRoot;
        private bool isWorldMapMode = false;

        public bool IsWorldMapMode => isWorldMapMode;

        public void BuildCityScene(string nation = "indonesia")
        {
            if (cityRoot != null) Destroy(cityRoot);
            cityRoot = new GameObject("CityTurf3D");

            // Coastal river water + lush grass island + Royal Highway road
            CreateBlock(cityRoot.transform, "SeaWater", new Vector3(0, -0.9f, 0), new Vector3(90, 0.4f, 90), new Color(0.12f, 0.48f, 0.68f));
            CreateBlock(cityRoot.transform, "IslandGrass", new Vector3(0, -0.4f, 0), new Vector3(32, 0.9f, 32), new Color(0.24f, 0.56f, 0.24f));
            CreateBlock(cityRoot.transform, "RoyalHighway", new Vector3(0, 0.06f, -11.5f), new Vector3(3.6f, 0.08f, 10f), new Color(0.74f, 0.68f, 0.54f));
            CreateBlock(cityRoot.transform, "StoneCourtyard", new Vector3(0, 0.05f, 0), new Vector3(17, 0.08f, 17), new Color(0.58f, 0.54f, 0.47f));

            // Multi-tiered Nation Citadel
            SpawnCastleStructure(cityRoot.transform, new Vector3(0, 0.1f, 3.5f), nation, 1.35f);

            // Stone Walls & 4 Corner Watchtowers
            CreateBlock(cityRoot.transform, "WallN", new Vector3(0, 0.9f, 8.6f), new Vector3(17.5f, 1.8f, 0.9f), new Color(0.62f, 0.58f, 0.52f));
            CreateBlock(cityRoot.transform, "WallW", new Vector3(-8.6f, 0.9f, 0), new Vector3(0.9f, 1.8f, 17.5f), new Color(0.62f, 0.58f, 0.52f));
            CreateBlock(cityRoot.transform, "WallE", new Vector3(8.6f, 0.9f, 0), new Vector3(0.9f, 1.8f, 17.5f), new Color(0.62f, 0.58f, 0.52f));
            CreateBlock(cityRoot.transform, "GateL", new Vector3(-5.0f, 1.0f, -8.6f), new Vector3(7.2f, 2.0f, 1.0f), new Color(0.62f, 0.58f, 0.52f));
            CreateBlock(cityRoot.transform, "GateR", new Vector3(5.0f, 1.0f, -8.6f), new Vector3(7.2f, 2.0f, 1.0f), new Color(0.62f, 0.58f, 0.52f));

            // Inner Buildings
            CreateBlock(cityRoot.transform, "Barracks", new Vector3(-4.6f, 0.85f, -1.8f), new Vector3(3.0f, 1.7f, 3.0f), new Color(0.68f, 0.25f, 0.20f));
            CreateBlock(cityRoot.transform, "Academy", new Vector3(4.6f, 1.0f, -1.8f), new Vector3(3.0f, 2.0f, 3.0f), new Color(0.20f, 0.45f, 0.72f));
            CreateBlock(cityRoot.transform, "Forge", new Vector3(-4.8f, 0.75f, 3.8f), new Vector3(2.5f, 1.5f, 2.5f), new Color(0.32f, 0.34f, 0.38f));
            CreateBlock(cityRoot.transform, "Hospital", new Vector3(4.8f, 0.75f, 3.8f), new Vector3(2.5f, 1.5f, 2.5f), new Color(0.88f, 0.90f, 0.92f));

            // Outer Farms & Tropical Trees
            CreateBlock(cityRoot.transform, "FarmW", new Vector3(-12f, 0.15f, -3f), new Vector3(3.8f, 0.3f, 3.8f), new Color(0.76f, 0.66f, 0.22f));
            CreateBlock(cityRoot.transform, "FarmE", new Vector3(12f, 0.15f, -3f), new Vector3(3.8f, 0.3f, 3.8f), new Color(0.76f, 0.66f, 0.22f));
            SpawnTree(cityRoot.transform, new Vector3(-12f, 0.1f, 5f));
            SpawnTree(cityRoot.transform, new Vector3(12f, 0.1f, 5f));
            SpawnTree(cityRoot.transform, new Vector3(-11f, 0.1f, -10f));
            SpawnTree(cityRoot.transform, new Vector3(11f, 0.1f, -10f));

            cityRoot.SetActive(!isWorldMapMode);
        }

        public async void ToggleMapMode()
        {
            isWorldMapMode = !isWorldMapMode;
            if (cityRoot != null) cityRoot.SetActive(!isWorldMapMode);

            if (isWorldMapMode)
            {
                await LoadAndRenderMapAsync();
            }
            else if (mapRoot != null)
            {
                mapRoot.SetActive(false);
            }
        }

        public async System.Threading.Tasks.Task LoadAndRenderMapAsync()
        {
            if (mapRoot != null) Destroy(mapRoot);
            mapRoot = new GameObject("WorldMap3D");

            // Continent grass, winding river, and diagonal Royal Highway
            CreateBlock(mapRoot.transform, "ContinentGrass", new Vector3(150, -0.5f, 150), new Vector3(360, 0.9f, 360), new Color(0.22f, 0.50f, 0.24f));
            CreateBlock(mapRoot.transform, "RiverMain", new Vector3(135, -0.02f, 150), new Vector3(14, 0.1f, 360), new Color(0.14f, 0.54f, 0.76f));
            var road = CreateBlock(mapRoot.transform, "RoyalHighway", new Vector3(150, 0.05f, 150), new Vector3(7, 0.08f, 280), new Color(0.78f, 0.72f, 0.56f));
            road.transform.rotation = Quaternion.Euler(0, 45f, 0);

            WorldMapResponse map = await nakamaClient.GetWorldMapAsync();
            foreach (var tile in map.tiles)
            {
                SpawnTileObject(tile);
            }

            // Central Guild Citadel / Wonder at (50, 50) with Glowing Teal-Gold Ring
            Vector3 wonderPos = new Vector3(50 * tileSpacing, 0.1f, 50 * tileSpacing);
            SpawnCastleStructure(mapRoot.transform, wonderPos, "indonesia", 2.2f);
            var ring = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            ring.name = "WonderBeaconRing";
            ring.transform.SetParent(mapRoot.transform);
            ring.transform.position = wonderPos + new Vector3(0, 0.05f, 0);
            ring.transform.localScale = new Vector3(12f, 0.08f, 12f);
            ring.GetComponent<Renderer>().material.color = new Color(0.15f, 0.85f, 0.65f);

            if (Camera.main != null && nakamaClient.CurrentKingdom != null)
            {
                var c = nakamaClient.CurrentKingdom.coords;
                Camera.main.transform.position = new Vector3(c.x * tileSpacing, 30f, c.y * tileSpacing - 28f);
                Camera.main.transform.LookAt(new Vector3(c.x * tileSpacing, 0f, c.y * tileSpacing));
            }
        }

        private void SpawnTileObject(WorldTile tile)
        {
            Vector3 pos = new Vector3(tile.x * tileSpacing, 0.1f, tile.y * tileSpacing);
            if (tile.type == "castle")
            {
                SpawnCastleStructure(mapRoot.transform, pos, tile.nation ?? "indonesia", 0.9f);
                // Green Peace Shield Ring
                var shield = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                shield.transform.SetParent(mapRoot.transform);
                shield.transform.position = pos + new Vector3(0, 0.05f, 0);
                shield.transform.localScale = new Vector3(4.2f, 0.08f, 4.2f);
                shield.GetComponent<Renderer>().material.color = new Color(0.2f, 0.88f, 0.45f);
            }
            else if (tile.type == "monster")
            {
                var go = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                go.name = $"Monster_{tile.label}_Lv{tile.level}";
                go.transform.SetParent(mapRoot.transform);
                go.transform.position = pos + new Vector3(0, 1.0f, 0);
                go.transform.localScale = Vector3.one * 2.0f;
                go.GetComponent<Renderer>().material.color = new Color(0.88f, 0.22f, 0.22f);
            }
            else
            {
                var go = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                go.name = $"Resource_{tile.label}_Lv{tile.level}";
                go.transform.SetParent(mapRoot.transform);
                go.transform.position = pos + new Vector3(0, 0.4f, 0);
                go.transform.localScale = new Vector3(2.2f, 0.4f, 2.2f);
                go.GetComponent<Renderer>().material.color = new Color(0.85f, 0.72f, 0.22f);
            }
        }

        private void SpawnCastleStructure(Transform parent, Vector3 pos, string nation, float scale)
        {
            Color roofColor = new Color(0.85f, 0.68f, 0.20f); // Indonesia gold-crimson
            if (nation == "malaysia") roofColor = new Color(0.14f, 0.38f, 0.82f);
            else if (nation == "china") roofColor = new Color(0.14f, 0.56f, 0.36f);
            else if (nation == "japan") roofColor = new Color(0.65f, 0.16f, 0.24f);
            else if (nation == "germany") roofColor = new Color(0.55f, 0.58f, 0.64f);
            else if (nation == "thailand") roofColor = new Color(0.9f, 0.72f, 0.25f);
            else if (nation == "vietnam") roofColor = new Color(0.6f, 0.38f, 0.18f);
            else if (nation == "turkey") roofColor = new Color(0.7f, 0.12f, 0.2f);
            else if (nation == "britain") roofColor = new Color(0.18f, 0.26f, 0.48f);

            var root = new GameObject($"Castle_{nation}");
            root.transform.SetParent(parent, false);
            root.transform.position = pos;
            root.transform.localScale = Vector3.one * scale;

            CreateBlock(root.transform, "Keep", new Vector3(0, 1.1f, 0), new Vector3(3.2f, 2.2f, 3.2f), new Color(0.82f, 0.78f, 0.68f));
            CreateBlock(root.transform, "Tier2", new Vector3(0, 2.4f, 0), new Vector3(3.6f, 0.6f, 3.6f), roofColor);
            CreateBlock(root.transform, "Spire", new Vector3(0, 3.2f, 0), new Vector3(1.5f, 1.2f, 1.5f), new Color(0.92f, 0.76f, 0.22f));
        }

        private void SpawnTree(Transform parent, Vector3 pos)
        {
            var trunk = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            trunk.transform.SetParent(parent, false);
            trunk.transform.position = pos + new Vector3(0, 0.7f, 0);
            trunk.transform.localScale = new Vector3(0.3f, 0.7f, 0.3f);
            trunk.GetComponent<Renderer>().material.color = new Color(0.45f, 0.30f, 0.18f);

            var crown = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            crown.transform.SetParent(parent, false);
            crown.transform.position = pos + new Vector3(0, 1.6f, 0);
            crown.transform.localScale = new Vector3(1.4f, 1.0f, 1.4f);
            crown.GetComponent<Renderer>().material.color = new Color(0.16f, 0.55f, 0.22f);
        }

        public void ResetCameraToCity()
        {
            if (Camera.main != null)
            {
                Camera.main.transform.position = new Vector3(0f, 17f, -19f);
                Camera.main.transform.LookAt(new Vector3(0f, 1f, 1f));
            }
        }

        private GameObject CreateBlock(Transform parent, string name, Vector3 pos, Vector3 scale, Color color)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            go.name = name;
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            go.transform.localScale = scale;
            go.GetComponent<Renderer>().material.color = color;
            return go;
        }
    }
}
