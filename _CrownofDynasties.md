# Crown of Dynasties — Complete Game Design, Tech & Production Plan

> **Genre:** 3D Mobile 4X Strategy & Hero RPG Hybrid (inspired by *Lords Mobile* & *Rise of Kingdoms*)  
> **Tech Stack:** Unity (C# / URP) + Nakama (Go / TypeScript) + PostgreSQL + Redis + Docker  
> **Target Platforms:** Android and iOS for v1.0. Steam with cross-play and cross-save is planned after launch.

---

## 1. Game Concept & Story

### Title
**Crown of Dynasties** *(verified clean against Google Play / App Store listings during concepting; perform formal trademark checks in target regions before publishing).*

### Core Premise (*The Shattered Crown*)
Centuries ago, a mythical relic known as the **Crown of Ages** united the realms in peace. When it shattered, time and space fractured—pulling the greatest kingdoms, sultans, emperors, and warlords from across history into one contested continent.

Players are chosen as the **Successor** of their chosen nation. Starting from a ruined frontier fortress, they rebuild their citadel, awaken legendary heroes from their homeland's history, forge Guild alliances, and march toward the **Central Wonder** to reforge the Crown.

### Two Interconnected Modes
1. **Single-Player Campaign (Hero Stages):** Play through your chosen nation's historical chapters (e.g., *The Palapa Oath*, *Defense of Melaka*) to unlock, gear up, and level up heroes.
2. **Multiplayer World Map:** All nations share live Kingdoms—alliances and guilds from any country can cooperate or battle for resources, Monster Hunts, and the Central Wonder.

---

## 2. v1.0 Roster Target (25 Heroes)

To keep v1.0 achievable, launch with **5 Countries × 5 Heroes = 25 Heroes** (**18 Free + 7 Premium**), then release the remaining heroes and countries as monthly/seasonal updates.

### Global Nation-Choice Rules (Built for Worldwide Players)
- **Open to All Players:** Any player worldwide can freely choose any nation (no IP/region lock).
- **Cross-Nation Guilds Encouraged:** Players from different chosen countries can join the **same Guild** together (rewarded by the *United Dynasty* combo & *1-Tap Chat Auto-Translation*).
- **Switchable Later:** Players can change their Nation anytime using the **Dynasty Charter** item without losing Castle progress.
- **Visual Identity:** Nation choice changes the starter hero and the castle identity, plus the crest, header banner motif, and accent hue. Layout and components stay identical (§22.8); key art is optional.

### 1. 🇮🇩 Indonesia (Nusantara)
| Hero | Role | Tier / Acquisition |
| :--- | :--- | :--- |
| **Pattimura** | Infantry / Duelist | Free (Starter) |
| **Raden Wijaya** | Tactician / Admin | Free (Campaign) |
| **Cut Nyak Dien** | Ranged / Assassin | Free (Campaign) |
| **Raden Patah** | Support / Healer | Free (Guild / Event) |
| **Gajah Mada** | Infantry / Tank | Premium (Flagship Legendary) |

### 2. 🇲🇾 Malaysia (Melaka & Malay Sultanates)
| Hero | Role | Tier / Acquisition |
| :--- | :--- | :--- |
| **Parameswara** | Commander / Builder | Free (Starter) |
| **Tok Janggut** | Ranged / Marksman | Free (Campaign) |
| **Tun Perak** | Tactician / Admin | Free (Campaign) |
| **Mat Kilau** | Infantry / Ambush | Free (Guild / Event) |
| **Hang Tuah** | Infantry / Duelist | Premium (Flagship Legendary) |

### 3. 🇨🇳 China (Dynasties & Three Kingdoms)
| Hero | Role | Tier / Acquisition |
| :--- | :--- | :--- |
| **Qin Shi Huang** | Commander / Builder | Free (Starter) |
| **Hua Mulan** | Ranged / Archer | Free (Campaign) |
| **Guan Yu** | Infantry / Duelist | Free (Campaign) |
| **Zhuge Liang** | Tactician / Mage | Premium (Starter Pack) |
| **Lu Bu** | Cavalry / Berserker | Premium (Flagship Legendary) |

### 4. 🇯🇵 Japan (Sengoku & Samurai)
| Hero | Role | Tier / Acquisition |
| :--- | :--- | :--- |
| **Toyotomi Hideyoshi** | Admin / Builder | Free (Starter) |
| **Tomoe Gozen** | Ranged / Archer | Free (Campaign) |
| **Tokugawa Ieyasu** | Infantry / Tank | Free (Campaign) |
| **Miyamoto Musashi** | Infantry / Duelist | Premium (Starter Pack) |
| **Oda Nobunaga** | Ranged / Matchlock | Premium (Flagship Legendary) |

### 5. 🇩🇪 Germany (Holy Roman Empire & Prussia)
| Hero | Role | Tier / Acquisition |
| :--- | :--- | :--- |
| **Siegfried** | Infantry / Duelist | Free (Starter) |
| **Hildegard von Bingen** | Support / Healer | Free (Campaign) |
| **Otto von Bismarck** | Admin / Economy | Free (Campaign) |
| **Frederick Barbarossa** | Cavalry / Heavy Charge | Free (Guild / Event) |
| **Charlemagne** | Commander / Rally | Premium (Flagship Legendary) |

---

## 3. Post-Launch Expansion Backlog (Up to 90 Heroes / 9 Countries)

### Additional Heroes for Launch Countries (+5 Each)
- **🇮🇩 Indonesia:** Hayam Wuruk, Pangeran Diponegoro, Sultan Hasanuddin, Tribhuwana Wijayatunggadewi, Ken Arok
- **🇲🇾 Malaysia:** Sultan Mansur Shah, Tun Fatimah, Hang Jebat, Laksamana Hang Nadim, Dato' Bahaman
- **🇨🇳 China:** Cao Cao, Sun Tzu, Zhao Yun, Yue Fei, Diao Chan
- **🇯🇵 Japan:** Takeda Shingen, Uesugi Kenshin, Hattori Hanzo, Date Masamune, Sanada Yukimura
- **🇩🇪 Germany:** Frederick the Great, Arminius (Hermann), Götz von Berlichingen, Gebhard von Blücher, Albrecht von Wallenstein

### Expansion Countries (10 Heroes Each)
- **🇹🇭 Thailand (Siam):** King Naresuan, King Taksin, Queen Suriyothai, Phraya Phichai, King Narai, Thao Suranari (Ya Mo), King Ramkhamhaeng, Nai Khanom Tom, Bang Rachan, Prince Damrong
- **🇻🇳 Vietnam (Dai Viet):** Tran Hung Dao, Nguyen Hue (Quang Trung), Le Loi, Lady Trieu (Ba Trieu), Trung Trac, Trung Nhi, Ngo Quyen, Ly Thuong Kiet, Nguyen Trai, Dinh Bo Linh
- **🇹🇷 Ottoman / Turkey:** Sultan Mehmed II, Suleiman the Magnificent, Ertugrul Gazi, Barbarossa (Hayreddin), Alp Arslan, Osman I, Hurrem Sultan, Kilic Ali Pasha, Kara Fatma, Piri Reis
- **🇬🇧 Britain / England:** King Arthur, Richard the Lionheart, Merlin, Robin Hood, Boudica, Sir Lancelot, Admiral Horatio Nelson, Duke of Wellington, Queen Elizabeth I, Queen Victoria

---

## 4. Hero Mechanics, Storytelling & Legal Guidelines

### Stats, Skills & Power
Each hero has:
1. **Combat / RPG Stats (Hero Stages):** HP, Attack, Defense, Crit Rate, Attack Speed, plus **1 Active Ultimate Skill**.
2. **Army / Turf Passive Skills (World Map & City):** e.g., `+25% Infantry HP`, `+15% Construction Speed`, `+15% Rally Attack`.
3. **Dynamic Power (Might):**
   `Hero Power = (Base Power + Level × Growth) × Star Multiplier + Gear/Skill Bonus`
   Calculated server-side in Nakama to update Total Kingdom Might and Leaderboards.

### Combat and Recovery Rules

- **Dynasty Siege:** Position heroes at available defense points and aim Ultimates when their cooldowns expire. Win the tutorial by defeating the final wave while the gate still stands.
- **Campaign:** Choose a formation before combat. Basic attacks run automatically, and players control Ultimate timing and targeting. First-clear rewards are granted once, with replay rewards defined separately.
- **Kingdom map:** Preview the target, troop composition, and arrival time before dispatch. The server resolves combat on arrival and publishes a report showing troop counters, buffs, casualties, and loot.
- **Protection:** Attacking another player ends beginner protection. A castle defense loss triggers a temporary shield after resolution. Wounded troops can recover up to Hospital capacity, and overflow follows the casualty rules displayed for that event. KvK revival applies when that mode is enabled.
- **Fair play:** Offer earnable counters and access to abilities essential to PvP. Test hero purchases, VIP, and speedups for combat power and progression advantages before selling them. Start with cosmetics.

### Hero Storytelling (3-Layer Lore)
Every hero includes a **Title**, **Famous Quote**, and **3 Unlockable Lore Chapters**:
- **Chapter I (Level 1):** Origin story.
- **Chapter II (★3):** Defining battle or turning point.
- **Chapter III (★5):** Legacy + small stat/gem reward.

### Sample `heroes.json` Schema
```json
{
  "id": "id_gajah_mada",
  "nation": "indonesia",
  "name": "Gajah Mada",
  "title": "Mahapatih of Majapahit",
  "rarity": "legendary",
  "role": "infantry_tank",
  "acquisition": "premium_pack",
  "iap_product_id": "hero_pack_gajah_mada_01",
  "base_power": 1200,
  "quote": "I will not taste palapa until the Nusantara is united.",
  "stats": {
    "hp": 4500,
    "attack": 320,
    "defense": 410,
    "crit_rate": 0.08,
    "attack_speed": 1.0
  },
  "skills": {
    "ultimate": {
      "name": "Sumpah Palapa",
      "description": "Slams the ground, dealing 280% AoE damage and stunning enemies for 2.5s.",
      "cooldown_sec": 12
    },
    "army_buff_1": {
      "name": "Majapahit Shieldwall",
      "type": "infantry_hp",
      "value_percent": 25
    },
    "army_buff_2": {
      "name": "Unifier's Might",
      "type": "rally_attack",
      "value_percent": 15
    }
  },
  "lore": {
    "chapter_1": "...",
    "chapter_2": "...",
    "chapter_3": "..."
  }
}
```

### Copyright & IP Safety Checklist
- Historical names and centuries-old folklore are in the **public domain**.
- **Must be 100% original:** 3D models, 2D portraits, skill icons, and written lore/descriptions (never copy assets or text from other games).
- Treat national heroes respectfully and avoid living/modern figures.

---

## 5. Visual Design, Gear & Branding

### Hero Art Direction
- **Style:** Stylized Semi-Realistic / Heroic-3D (bold silhouettes, slightly oversized weapons/pauldrons, vibrant colors for small mobile screens).
- **Nation Signature Palettes:**
  - 🇮🇩 **Indonesia:** Crimson Red & Gold/Bronze (Batik sash, Majapahit crown, wavy Keris, Garuda shield)
  - 🇲🇾 **Malaysia:** Royal Blue, Teal & Gold (*Tengkolok*, *Songket* tunic, *Keris Taming Sari*)
  - 🇨🇳 **China:** Jade Green, Crimson & Gold (Dragon pauldrons, *Guan Dao*, scholar robes)
  - 🇯🇵 **Japan:** Indigo, Lacquer Red & Obsidian (*Kabuto* helm, *O-Yoroi* armor, Katana)
  - 🇩🇪 **Germany:** Steel Silver, Black & Eagle Gold (Gothic plate armor, *Zweihänder*)

### UI & HUD — One Shared Template (All Nations)
- **Rule:** Every nation and every screen uses **one UI/HUD kit** — the same layout grid, panels, buttons, tabs, badges, resource pills, quest tracker, chat strip, and dock. Nations do not get separate UI reskins.
- **Template:** Dark navy bevelled panels, warm gold borders, cream labels, simple illustrated icons (the approved City HUD key art). One icon stroke weight and one frame language across City, World Map, Campaign, Guild, and Shop — no mixing of gold, blue, and flat icon kits.
- **Brand palette:** Obsidian `#0E1116` panels, Royal Gold `#D4AF37` frames, cream text. Reserve state colors (red badge = claimable/alert) and use them consistently everywhere.
- **Nation identity in UI:** Crest/emblem in the profile plate, a nation banner motif on headers, and one accent-trim color variant. No layout or component differences between nations.
- **Nation differentiation:** Outside the HUD, only the starter hero and the castle identity differ per nation (§22.8). Every other screen uses the shared kit.
- **Localization & readability:** One text system sized for 9 languages (EN, ID, MS, VI, TH, PH, ZH, JA, DE) with mobile minimum sizes; never bake text into art.
- **Implementation:** One Unity prefab/theme set shared by all nations; switching nation swaps theme tokens (crest, header banner motif, accent hue), not layouts or components.
- **Binding spec:** §22 UI Kit Standard defines components, states, tokens, mandatory HUD elements, the screen inventory, and the review gate.

### Hang Tuah Visual Progression (No Gear vs. Complete Gear)
| Slot | No Gear (Starter / Lv 1) | Complete Gear (Legendary / Max) |
| :--- | :--- | :--- |
| **Head** | Simple tied cloth headband | **Tengkolok Diraja** (royal-blue folded headpiece with gold crest) |
| **Chest** | Plain light-cotton *Baju Melayu* | **Melaka Songket Armor** (royal-blue & gold tunic + bronze/gold plates) |
| **Shoulders** | Bare fabric sleeves | **Lamellar Pauldrons** (gold-trimmed overlapping guards) |
| **Hands & Legs** | Cloth wraps, loose trousers, sandals | **Armored Gauntlets & Greaves** (gold-engraved bracers & war boots) |
| **Cape** | None | **Laksamana Cloak** (flowing dark-teal & gold-bordered cape) |
| **Weapon** | Plain wooden training *keris* | **Keris Taming Sari** (glowing wavy golden-steel keris with teal aura) |

### Starter Hero Art References

- [Pattimura — without gear and full gear](Assets/pattimura-character-sheet.png)
- [Parameswara — without gear and full gear](Assets/parameswara-character-sheet.png)

These sheets show visual progression. The Bronze Bracer is the first equippable piece after Monster Hunt. The full sets serve as later art targets.

### Commander / Lord Gear System
- **6–8 Slots:** Weapon, Helmet, Armor, Boots, Off-Hand/Shield, 2–3 Accessories.
- **Presets:** 1-tap swap between **Builder Set**, **Research Set**, and **War Set**.
- **Rarity Grades:** Common (White) → Uncommon (Green) → Rare (Blue) → Epic (Purple) → Legendary (Gold) → Mythic (Red).
- **Crafting Loop:** Combine 4 lower-grade items + **World Map Monster Hunt Materials** (*Garuda, Naga, Oni, Lindworm, Nian Beast*).
- **Iconic Cultural Gear Examples:** *Keris Majapahit*, *Keris Taming Sari*, *Green Dragon Crescent Blade*, *Muramasa Katana*, *Zweihänder Greatsword*.

### Logo & App Icon Blueprint
- **Emblem:** Glowing **Shattered Royal Gold Crown** with a teal energy fissure + **crossed Keris & Broadsword** on an obsidian-crimson heraldic shield.
- **Colors:** Royal Gold (`#D4AF37`), Imperial Crimson (`#8B1E1E`), Nusantara Emerald-Teal (`#145349`), Obsidian (`#0E1116`).
- **Two Assets:**
  1. **Title Logo:** Full `"CROWN OF DYNASTIES"` chiseled 3D metallic serif typography + emblem.
  2. **App Store Icon (1024×1024):** No text—close-up of the glowing Shattered Crown + crossed weapons on a dark shield (or fierce hero portrait).

---

## 6. Complete Tech Stack & Infrastructure

### Architecture Overview
```text
crown-of-dynasties/
├── server/          # docker-compose.yml + Nakama TypeScript/Go runtime + configs (heroes.json, gear.json)
└── client/          # Unity 3D (URP) mobile project
```

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Game Client** | **Unity 6 LTS (C#, URP)** | Cross-platform 3D app (Android, iOS, Steam PC in 16:9 Landscape) |
| **UI & Polish** | **uGUI + TextMeshPro + DOTween** | Strategy menus, chat, mail, battle reports, smooth animations |
| **Asset Streaming** | **Unity Addressables** | On-demand downloads for heroes, castle skins, & map biomes |
| **Mobile & PC SDKs** | **Nakama Unity SDK, Unity IAP, Steamworks, FCM + APNs** | Auth, WebSockets, IAP validation, PC cross-play, push alerts |
| **Game Server** | **Nakama** (Go or TypeScript runtime) | Accounts, Guilds, Chat, Leaderboards, Storage, Timers & Combat |
| **Database** | **PostgreSQL 16** (or CockroachDB at scale) | Player profiles, buildings, heroes, gear, guilds, world tiles |
| **Cache / Spatial** | **Redis** | Fast `(x, y)` world map queries, active marches, rate limiting |
| **Cloud & CDN** | **Docker → Kubernetes + Caddy/NGINX + Cloudflare R2/S3** | Hosting, SSL (`https://` / `wss://`), Addressables CDN |
| **Payments & APIs** | **Codashop / UniPin / Xsolla + Cloud Translate / DeepL** | SEA direct e-wallet top-ups + 1-tap chat translation (v1.1) |
| **Monitoring & Dev** | **Prometheus + Grafana + Sentry + Firebase Analytics** | Server metrics, crash tracking, retention telemetry |
| **Team & Art Tools** | **VS Code, GitHub + Git LFS, Blender + Mixamo, Google Sheets** | Coding, large binary versioning, 3D/animations, JSON balance |

### Day 1 Free Toolkit (Install Today — \$0)
- **Docker Desktop**, **Unity Hub (Unity 6 LTS)**, **Visual Studio Code**, and **Git / GitHub Desktop (with Git LFS)**.

### Infrastructure Scaling Path
1. **Local Dev (\$0):** Docker Desktop (`nakama` + `postgres`) + Unity Editor on `127.0.0.1:7350`.
2. **Alpha / Phone Testing (~\$20–\$50/mo):** Single cloud VM (4 vCPU, 8 GB RAM) running Docker Compose behind Caddy/NGINX with SSL.
3. **Soft Launch / 1–5k CCU (~\$100–\$300/mo):** Managed PostgreSQL + Managed Redis + Cloudflare R2 CDN + FCM/APNs.
4. **Multi-Kingdom Scale:** Kubernetes (EKS/GKE) with clustered Nakama nodes sharded per Kingdom.

---

## 7. Quick-Start Setup & Downloads

### Official Downloads
- **Docker Desktop:** https://www.docker.com/get-started/
- **Unity Hub:** https://unity.com/download
- **Visual Studio Code:** https://code.visualstudio.com/
- **Nakama Server Releases:** https://github.com/heroiclabs/nakama/releases
- **Nakama Project Template:** https://github.com/heroiclabs/nakama-project-template
- **Nakama Unity SDK:** https://github.com/heroiclabs/nakama-unity/releases (or via Package Manager Git URL: `https://github.com/heroiclabs/nakama-unity.git?path=/Packages/Nakama`)
- **Nakama Docs:** https://heroiclabs.com/docs/nakama/

### Local `docker-compose.yml`
```yaml
services:
  postgres:
    container_name: postgres
    image: postgres:16.8-alpine
    environment:
      - POSTGRES_DB=nakama
      - POSTGRES_PASSWORD=localdb
    volumes:
      - data:/var/lib/postgresql/data
    expose:
      - "5432"
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "postgres", "-d", "nakama"]
      interval: 3s
      timeout: 3s
      retries: 5

  nakama:
    container_name: nakama
    image: registry.heroiclabs.com/heroiclabs/nakama:3.37.0
    entrypoint:
      - "/bin/sh"
      - "-ecx"
      - >
        /nakama/nakama migrate up --database.address postgres:localdb@postgres:5432/nakama &&
        exec /nakama/nakama --name nakama1 --database.address postgres:localdb@postgres:5432/nakama --logger.level DEBUG
    depends_on:
      postgres:
        condition: service_healthy
    volumes:
      - ./:/nakama/data
    expose:
      - "7349"
      - "7350"
      - "7351"
    ports:
      - "7349:7349"
      - "7350:7350"
      - "7351:7351"
    healthcheck:
      test: ["CMD", "/nakama/nakama", "healthcheck"]
      interval: 10s
      timeout: 5s
      retries: 3

volumes:
  data:
```
Run `docker compose up -d` and open the Nakama Console at `http://localhost:7351`.

### Unity Connection Test (`NakamaTest.cs`)
```csharp
using UnityEngine;
using Nakama;

public class NakamaTest : MonoBehaviour
{
    async void Start()
    {
        var client = new Client("http", "127.0.0.1", 7350, "defaultkey");
        var session = await client.AuthenticateDeviceAsync(SystemInfo.deviceUniqueIdentifier);
        Debug.Log($"Connected! User ID: {session.UserId}");
    }
}
```

---

## 8. Team Management & Release Roadmap

### Lean Team Structure (3–5 People)
- **Project Lead / Game Designer:** Vision, hero lore, economy & combat balance, sprint priorities.
- **Unity Client Developer:** UI, Turf buildings, World Map camera, Hero Stages.
- **Backend Developer (Nakama):** Server-authoritative timers, combat math, Guilds, IAP receipt validation, map sync.
- **1–2 Artists (Part-Time/Freelance):** 2D Hero Portraits/UI + modular 3D assets (leveraging Unity Asset Store packs + Mixamo).
- **QA / Playtester (Part-Time):** Device testing on Android/iOS.

### Management Stack
- **Version Control:** GitHub + **Git LFS** (for Unity binaries/textures).
- **Project Tracking:** Linear, Trello, or Notion (2-week Sprints).
- **Balance Data:** Google Sheets → exported to JSON configs (`heroes.json`, `buildings.json`, `gear.json`).
- **Build Distribution:** Firebase App Distribution (Android) & TestFlight (iOS).
- **Comms:** Discord/Slack (10-min standups 3x/week).

### Build Milestones and Acceptance Criteria

1. **First playable.** Choose Indonesia or Malaysia, play one active Dynasty Siege with a starter, then spend the reward to rebuild the Castle, Wall, Barracks, and two resource buildings. Train the three troop types, clear one Campaign stage per nation, and use a hero bonus in the city or army. Pass when the flow runs on a phone and progress, rewards, and timers remain correct after reopening the app.
2. **Soft launch.** Open one three-ring Kingdom with gathering, scouting, marches, Monster Hunts, a basic Forge, and battle reports. Enable Guild membership, chat, Help, reinforcements, one Dark Citadel rally, Hospital healing, and beginner and post-defeat shields. Pass when two guilds can complete rallies and a Throne War, including troop recovery, reward claims, and consistent results after reconnecting.
3. **Public v1.0.** Complete the five-nation, 25-hero target after validating Campaign, phone performance, and the economy. Use Throne War as the main war event. Include account recovery, support, moderation, crash telemetry, a 30 FPS mode, and a cosmetic shop with purchase validation.
4. **Post-launch seasons.** Test Weekly Fortress War after Throne War participation and scoring stabilize. Enable two-Kingdom KvK once two active Kingdoms are available and matchmaking, anti-point-trading, auto-return, and revival pass testing. Schedule the §16 backlog by dependency.

### 3 Golden Rules
1. **Agree on JSON Contracts First:** Unity and Nakama devs lock RPC names and payloads before each sprint.
2. **Playable Build Every Friday:** Ship a testable phone build every 1–2 weeks.
3. **Lock Scope Until Launch:** Move extra countries and features to the post-launch backlog.

---

## 9. Competitive Strategy, References & Core Differentiators

### Genre Competitors & Reference Map
| Category | Key Titles | What to Study |
| :--- | :--- | :--- |
| **Core 4X + Hero RPG** | *Lords Mobile*, *Mobile Royale*, *Viking Rise*, *Doomsday: Last Survivors* | Hero Stages, Gear Forge, Guild Fest, Rallies |
| **Historical Civilizations** | *Rise of Kingdoms*, *Age of Empires Mobile*, *Infinity Kingdom*, *Evony* | Nation selection, historical hero immersion, 5-hero squad combat |
| **Modern Hybrid Hook** | *Kingshot* (Century Games), *Whiteout Survival*, *State of Survival* | Active **Siege/Tower Defense** + living town simulation in the first 15 minutes |
| **Classic / Fantasy 4X** | *Call of Dragons*, *King of Avalon*, *Guns of Glory*, *Clash of Kings* | Cross-platform PC/Mobile UX, alliance territory control |

### 4 Differentiators That Make *Crown of Dynasties* Sell Better
1. **Own the Southeast Asia (SEA) + Global Historical Niche:** Almost no major 4X game lets players command **Indonesia** (*Gajah Mada, Cut Nyak Dien*) and **Malaysia** (*Hang Tuah, Tun Perak*) alongside China, Japan, and Germany—creating strong organic word-of-mouth on TikTok, YouTube, and Discord in one of the world's largest mobile gaming markets.
2. **Real Action in the First 15 Minutes ("No Fake Ads"):** Combine *Kingshot*-style active **Siege Defense** (move heroes, trigger Ultimates, defend walls from rebel waves) directly with *Lords Mobile* kingdom building.
3. **Fairer Monetization (Fix Extreme P2W Burnout):**
   - Generous hospital protection & seasonal Kingdom Power matchmaking so F2P/low-spenders aren't wiped out overnight.
   - Monetize primarily via **Battle Passes (\$4.99–\$9.99)**, **Castle Skins**, **Hero Skins**, **March Trails**, and convenience—keeping F2P players competitive through troop counters and Guild teamwork.
4. **Steam Expansion:** Schedule after mobile launch once PC controls, cross-save, and cross-play pass testing.

---

## 10. Signature Gameplay Features & Troop/Hero Class System

### 5 Signature Gameplay Features (Beyond Standard 4X Clones)
1. **Interactive "Dynasty Siege" Battles:** Instead of pure auto-play, players actively position their 5 heroes on castle walls/choke points and aim Ultimate skills against invading waves.
2. **Tactical Terrain & Weather on the World Map:** Jungle/forest terrain boosts ambush infantry (*Mat Kilau*, *Cut Nyak Dien*, *Arminius*), while Monsoon/Rain slows heavy Cavalry and buffs Naval/River units (*Hang Tuah*, *Sultan Hasanuddin*).
3. **"United Dynasty" Guild Rally Combos:** Each nation has 1 Signature Unit (*Bhayangkara Guard*, *Melaka Laksamana*, *Zhuge Crossbow*, *Samurai Matchlock*, *Gothic Knight*). Guild Rallies mixing **3+ different nations** trigger a **"United Dynasty" combo buff**.
4. **Guild Hero Lending (Mentor System):** Veteran Guildmates can lend 1 Hero to a newer member for tough Hero Stages or Base Defense, boosting retention and community loyalty.
5. **"No Wipe-Out" Fair War Protection:** Generous Hospital/Sanctuary recovery (wounded troops heal over time instead of dying permanently) + an automatic cooldown shield after a castle defeat.

### Troop & Hero Class System (3 Core + 2 Specialist)

#### 1. The 3 Core Combat Types (Counter Triangle)
- **Infantry** beats **Ranged / Archer** *(heavy shields close the gap)*
- **Ranged / Archer** beats **Cavalry** *(focus fire stops fast charges)*
- **Cavalry** beats **Infantry** *(flanking speed breaks shield walls)*

#### 2. Plus 2 Specialist Types
- **Siege / Artillery:** Weak in open-field fights, high damage against **Castle Walls & Towers** (key for *Dynasty Siege*).
- **Tactician / Support (Mixed / Utility):** Heals, shields, or stuns in Hero Stages; buffs **all** troop types or boosts Construction, Research, and Resource speed in the Kingdom.

Barracks provide Infantry, Ranged, and Cavalry to every nation. Campaign hero roles and troop classes are separate. Each nation uses the roster in §2, and players can unlock heroes from other nations through designated rewards. Across the shared roster, provide at least one earnable hero who supports each core troop class.

---

## 11. Endgame War Loop — The 2-Week "Sovereign Cycle"

### Week 1: Civil War — **Throne War** (Guild vs. Guild to Become King)
- **Format:** A **4-hour points-based battle** for control of the **Central Wonder + 4 Outer Sanctums** (respects players' sleep/work compared to 24-hour marathons).
- **Powers of the King:** The winning Guild Leader becomes **King** of the Kingdom, appoints **Royal Titles** (buffs for allies, debuffs for rivals), activates **Kingdom-Wide Buffs** (+20% Training/Research/Gathering), and distributes **Royal Reward Chests**.
- **Signature Twist:** The **Central Wonder re-themes to the King's Nation** — the winner's castle skin, banners, crest, and palette applied to the shared Wonder model, with no new architecture geometry — until the next Throne War (§22.8).

### First Throne War Test

- **Access and schedule.** Run the event in one Kingdom after Dark Citadel rallies, scouting, reinforcements, and defense reports pass testing. Show the schedule, countdown, eligibility, and rewards before registration. Register each participant for one Guild and keep that event affiliation fixed throughout the war.
- **Capture and hold the Wonder.** Use one Central Wonder for the first test. A Guild captures it by defeating its garrison or arriving first while it is vacant. Members of the holding Guild can reinforce the garrison. Award one point per second of control using server time. A vacant Wonder earns no points. Record ownership changes and show scores and remaining time.
- **Determine the winner.** The highest control score at closing wins. If tied, award victory to the Guild that reached its final score first. With zero points, declare no winner. The registered leader of the winning Guild becomes King, and the Wonder takes on their nation's castle skin, banners, and crest. Use a badge or cosmetic reward in the first test. Add titles with buffs and Outer Sanctums after validating the full format.
- **Close the event and return troops.** At closing, reject new event marches and return unfinished marches and the garrison. Combat finalized before closing stands. Account for surviving and wounded troops under each owner's Hospital rules, issue one reward per eligible participant, and save event results and contributions for the Kingdom Chronicle.
- **Acceptance criteria.** Two Guilds can trade control of the Wonder, see consistent scores after reconnecting, and receive consistent results and rewards. Test a tie, an unclaimed Wonder, a march arriving at closing, and duplicate claims. Four hours is the full-format target. Use a configurable shorter window in testing.

### Event Hub Rules

- Show Guild rallies and Throne War with local start and end times, countdown, eligibility, registration deadline where applicable, objectives, and rewards. Server timestamps determine transitions. Time-zone changes affect display only.
- For a rally, show Join, Joined, Departed, Cancelled, and Resolved. For Throne War, show Upcoming, Registration Open, Live, and Results. During live war, show current Wonder control, score, and time remaining. Link each event to its map target, rally screen, or results.
- Check eligibility again when joining or registering. Explain unavailable actions, including closed registration, missing Guild membership, or a full rally. Show whether a reward is pending, available to claim, or already delivered.
- **Acceptance check:** In two device time zones, the event starts at the same instant and shows the correct local time. Test reconnecting across phase changes, a cancelled rally, registration closing, and a repeated reward claim.

### Week 2: External War — **Kingshot-Style 2-Phase KvK** ("Clash of Realms")
1. **Fair Matchmaking & Unity Lock:** Match 2 Kingdoms by **Kingdom Age & Top-100 Active Power** (ignoring dead accounts). On Battle Day, **same-Kingdom friendly-fire attacks are disabled** so rival Guilds unite against the enemy server.
2. **Days 1–5 (Preparation Phase):** Daily themed races (Building/Research, Hero/Gear, Gathering, Monster Hunts, Troop Training) with a live tug-of-war bar. Winning Prep grants a **+10% War Buff** and first invasion gate.
3. **Day 6 (Battle Day — 12 Hours):** Free KvK Cross-Realm Teleports (with auto-return when KvK ends), **Crimson Enemy Nameplates + `[K#]` tags**, Wonder/Sanctum scoring (with anti-point-trading rules), and tiered Personal/Guild/Kingdom chests.
4. **Day 7 (Revival Phase):** **85% of troops lost in KvK are revived** in the KvK Sanctuary via Guild Help, Revival Scrolls, and Gems/Time—encouraging fearless all-out battles.
5. **KvK Safeguards & MVP Awards:**
   - **Seed Brackets (A/B/C/D):** Kingdoms are matched strictly by server age and Top-100 active power.
   - **Anti-Point-Trading:** Diminishing returns after hitting the same target 3+ times; 0 points for unequipped/low-level farm alts.
   - **Safe Auto-Return & Hospital Overflow:** Invaders automatically return near their Guild Hive when KvK ends; KvK losses bypass normal Hospital caps into the 85% Revival Sanctuary.
   - **14-Day MVP Titles:** Badges & Gems for **Top Prep Contributor** (F2P-friendly), **Top Rally Leader**, and **Top Garrison Defender**.

### Making Each Kingdom Unique & Memorable
- **Distinct Kingdom Biomes:** Archipelago (Monsoon & Coastal Ports), Highland (Snowy Passes & Cliffs), and Frontier Oasis (Golden Valleys & Sandstorms)—invading another Kingdom looks and plays differently.
- **King's Heritage Blessing:** The winning King's Nation sets the server buff until the next Throne War (*Indonesia:* Maritime +10% March / +15% Gather; *Malaysia:* Melaka Bastion +10% Garrison / +10% Gold; *China:* Imperial Academy +10% Research/Siege; *Japan:* Bushido +10% Infantry/Rally; *Germany:* Iron Fortress +10% Cavalry/Armor).
- **Stealable Kingdom Relics, Win-Streak Hall of Fame & Kings' Council Chat:** Winning KvK lets your Kingdom claim the rival's **Regional Relic** for 14 days, tracks server win streaks, and opens a private Kings' Council channel for seasonal diplomacy.
- **5 Signature War & Castle Twists:** **1v1 Champion Duel** (10-second pre-rally showdown between lead Heroes for +10% Morale Attack), **Living 3D Throne Room** (interactive Hero War Table & Relic display), **Cultural Festival Events**, **Underdog Comeback Buff** (*Spirit of Resistance* +15% Home Defense for losing defenders), and **Minor Tribe Alliances** (map mercenary squads).

### Why This Loop Works Best
- **Lean to Build in Nakama:** Matches **2 Kingdoms** at a time (no complex 4-Kingdom neutral map needed at launch).
- **Every Player Matters:** Builders win Prep Phase; fighters win Battle Day; Guilds win Throne War.

### Seasonal Event (Monthly / Bi-Monthly): **3-Kingdom "Tri-Realm War"**
- **Neutral "Shattered Continent" Map:** 3 matched Kingdoms spawn in 3 outer corners separated by Mountain Passes & Sea Ports, fighting inward for **1 Supreme Crown Wonder**.
- **Kings' Council & Formal Truces:** Kings can negotiate in the private Kings' Council and sign a visible **4-hour Non-Aggression Pact** (with a mandatory 30-minute warning before breaking a truce).
- **2v1 Anti-Gang-Up Balance:** If 1 Kingdom is attacked by both rivals at once, **Underdog Resistance** automatically grants **+25% Garrison Defense & +20% Hospital Healing Speed**.
- **Dynamic Comeback Scoring:** Holding the Wonder/Sanctums earns **Crown Points/min**, and breaking a rival Kingdom's Rally steals **10% of their active Wonder Score**—keeping the race thrilling until the final hour.
- **Supreme Emperor Prize & 85% Revival:** Winning King becomes **Supreme Emperor** for 30 days (exclusive Crown Castle Skin + server-wide blessing), with **85% Troop Revival** for all 3 Kingdoms afterward.
- **Tri-Realm UI, Map & Polish Mechanics:**
  - **3-Color Identification:** Blue (Your Kingdom), Crimson Red (Kingdom B), Royal Purple/Gold (Kingdom C) across Castles, Marches, and Wonder Rings.
  - **Connected Pass Gates & Contested Center:** Capture border Mountain Passes/Sea Ports to unlock the center; fight early over **Lv. 7–8 Gem Mines & Tri-Realm World Bosses**.
  - **3-Way Scoreboard HUD & Visible Truce Badges:** Live Crown Points bar, Truce Shield badges on allied castles, and 30-minute betrayal countdowns.
  - **Neutral Tribe Bidding, War Report Card & 30-Day Trophy:** Comeback mercenary buffs for the 3rd-place Kingdom, shareable post-war stat cards, and a 30-day Golden Tri-Realm Trophy in the winning Kingdom's Capital.

### Tier 3 (Every 3 Months — All Kingdoms): **The Grand Emperor War**
- **Who Qualifies:** Every Kingdom's **Current King** and top-ranked Guilds receive an **Imperial Summons** to enter the **Imperial Throne Map** (split into Regional Divisions once 50+ Kingdoms exist).
- **The Battle (4–6 Hours):** Guilds across all Kingdoms battle for **1 Golden Imperial Palace** and **6 Outer Imperial Forts**.
- **Powers of the Grand Emperor (90-Day Reign):** Exclusive Emperor Castle Skin & aura visible across all servers, **Global Royal Titles** (grant buffs or funny debuffs to *any* player in *any* Kingdom), **Global Festival Buff** (+15% Gathering/Training), **Emperor Gift Chests**, and permanent engraving in the **Global Hall of Emperors**.

### Additional Competitive & Unique War Modes
- **Guild War Arena (30v30 Instanced Match):** 1-hour scheduled Guild vs. Guild battle with **0% permanent troop loss** (all troops heal 100% afterward)—pure tactical coordination.
- **Weekly Fortress / Baron War:** 1–2 hour weekly battles for 6–8 Kingdom Fortresses giving 7-day Guild buffs (*+15% Training, +15% Gold, +10% Attack*) so mid-tier Guilds can hold territory.
- **Nations Cup (*World Heritage Tournament*):** Seasonal bracket where Guilds representing **Indonesia, Malaysia, China, Japan, and Germany** compete Nation vs. Nation.
- **Naval Armada War (*Battle of the Straits*):** Special Archipelago Sea Map where **Warships** led by naval heroes (*Hang Tuah, Sultan Hasanuddin, Barbarossa, Nelson*) capture Spice Islands & Sea Trade Routes.
- **Equalized Skill Championship (*Zero Pay-to-Win*):** Monthly tournament where all players receive identical troop counts and max-level Heroes—winning depends 100% on Hero Counters, Terrain, and Guild Timing.
- **Blood Moon Night (*2-Hour Chaos Event*):** Periodic 2-hour map event granting **2x War Points & Gem Drops** plus **2x Hospital healing speed**.
- **NPC Imperial Invasion (*Server Co-op Defense*):** An AI Dark Army invades the Kingdom—all Guilds must temporarily unite to defend the Central Wonder against 10 escalating boss waves.
- **Release order:** Throne War first. Weekly Fortress War and two-Kingdom KvK follow when they meet the §8 criteria. Schedule the other formats for later seasons.

---

## 12. Opening Storytelling & First-Time User Experience (FTUE)

### First Feature — Dynasty Siege

- Use one shared fortress map with a gate, two hero positions, and a few enemy waves ending in a boss.
- After choosing a nation, the player commands Pattimura (Indonesia) or Parameswara (Malaysia). Give each a distinct aimed Ultimate. Add the trial Legendary after the basic flow works.
- The player wins if the boss falls and the gate still stands. On defeat, offer an immediate retry. On victory, award resources and let the player spend them on the first Castle repair.
- Persist the battle result, reward claim, and repair progress. Reopening the app or reconnecting must never duplicate the reward.
- **Acceptance criteria:** A new player can choose either nation, win, and start the Castle repair within five minutes on a phone. Build Barracks and troop training next, then Campaign Chapter 1.

### First 5 Minutes Flow (After Registration)
1. **30-Second Intro Cutscene (With Skip Button):** 3–4 stylized 2D illustrated slides with subtle pan/zoom, voiceover, and subtitles showing the **Crown of Ages** shattering, timelines colliding, and a burning frontier fortress awaiting a **Successor**.
2. **Choose Your Nation (Minute 0:30):** Player selects **Indonesia, Malaysia, China, Japan, or Germany**, previewing the Flagship Legendary Hero's pose, 1-line quote, and starter nation bonus.
3. **Instant Action — First "Dynasty Siege" Battle (Minutes 1:00–3:00):** Instead of slow farm tutorials, the player defends their burning castle against rebel waves alongside their **Starter Hero** + a **Trial Legendary Hero** (*Gajah Mada* / *Hang Tuah* assisting for 1 battle), tapping/aiming Ultimate skills to clear the boss wave.
4. **Rebuild & Enter the Kingdom (Minutes 3:00–5:00):** The **Nation Advisor** (*Raden Wijaya*, *Tun Perak*, etc.) guides the player to repair the **Castle**, train initial troops (instant 5-second starter timers), start **Campaign Chapter 1**, and join a **Guild**.

### Campaign Chapter 1 — Indonesia and Malaysia

- **Access.** Complete the first Barracks training batch to unlock the chosen nation's stage. Trained troops stay in the city garrison for Kingdom marches. Heroes fight in Campaign.
- **Indonesia — The Palapa Oath.** Pattimura helps defend a courier at a Majapahit outpost. Win by defeating the enemy commander and keeping the courier alive. This encounter is fictional within *The Shattered Crown*.
- **Malaysia — Defense of Melaka.** Parameswara leads the defense at the harbor entrance. Win by stopping the final wave while the harbor gate still stands.
- **Controls.** Reuse hero positioning and aimed Ultimate controls from Dynasty Siege. Open each stage with a short dialogue that establishes the situation and objective. Show the win and loss conditions before combat.
- **Rewards.** The first clear awards 100 Hero EXP to the starter and 50 Timber to the city. Show hero EXP progress on the results screen. Award one Heritage Dossier for winning with the allied guard still alive. Players can replay the stage to complete this bonus objective. The dossier opens a cultural codex entry and illustrated collectible without a combat bonus.
- **Persistence.** The server stores the first clear and bonus objective separately. Grant each reward once per account per stage, including across reconnects and retried requests. Players can retry a defeat without losing city troops.

**Acceptance criteria.** On a phone, players from both nations can finish first training, unlock their stage, see its objectives, and win. After reconnecting, verify that 100 Hero EXP and 50 Timber were granted once, city troop counts are correct, and players can earn exactly one Heritage Dossier by completing the bonus objective on a replay.

**Follow-on feature.** Open World Map Gathering and Monster Hunt, then connect Monster Hunt material drops to starter Forge recipes.

### Guided Objective Path

- **Order:** Win the opening Dynasty Siege → rebuild the Castle and Wall → train the first Barracks batch → clear Campaign Chapter 1 → complete one gathering march → win the starter Monster Hunt → craft and equip the Bronze Bracer → join a Guild → complete a Dark Citadel rally.
- **Navigation:** Show the current available objective and a button that opens the relevant screen. Use the same objective view to explain prerequisites and show optional goals such as Heritage Dossiers.
- **Completion:** Read completion from saved gameplay events. Count eligible actions already completed before reopening the guide. The guide displays the rewards of each feature. Its completion checks do not grant a second copy.
- **Acceptance check:** Both starter nations can follow the guide through Campaign. Once multiplayer opens, the same path continues through the first rally. Reopen the game midway, complete an objective outside the guide, and verify that the correct next action and saved progress appear.

### Ongoing Storytelling (Low-Cost, High-Immersion)
- **Campaign Dialogue:** Short 2D hero portrait + 3-line dialogue before Hero Stage bosses.
- **Hero Lore (Chapters 1–3):** Unlocks progressively as heroes level up and gain stars.
- **Kingdom Chronicle (Living History):** A server-wide Monument recording real player milestones (e.g., *"Day 14: Guild X conquered the First Central Wonder"*).

---

## 13. Complete Item System (Standard + 40 Unique Signature Items)

### Standard 4X Essentials
- **Protection & War:** Peace Shield (4h, 8h, 24h, 3d), Anti-Scout (8h, 24h), Army Attack/Defense Boosts (+20%), Army Size Boost (+25%, +50%), Random/Targeted/Guild Relocators, March Recall & Speedups.
- **Progression:** Building, Research, Training, Healing, and Universal Speedups (1m–24h); safe Bagged Resource Packs (Food, Timber, Stone, Ore, Gold); Hero EXP Tomes, Hero Medals, Monster Hunt Energy, Gear Material Chests, Talent Reset Scrolls.

### Items by Release Phase

- **First playable:** Timber and Food go to the city balance. Campaign grants hero EXP and Timber directly. Store the Heritage Dossier as a collectible on bonus completion. Add Hero EXP Tomes once players can choose between heroes to upgrade.
- **Soft launch:** Open inventory for Forge Tokens, materials, gear, Peace Shields, Resource Packs, and March Recall. Introduce the Forge Pattern Voucher when recipe choice is available. Use Guild pins for coordination. Enable Signal Flare if testing shows a need for temporary markers.
- **Seasons:** Enable items tied to KvK, weather, hero lending, or migration once their systems are available. Add speedups after testing regular progression timers.

For every enabled item, define how it is earned, use conditions, effect, target, duration, usage limits, and failure feedback. Record the inventory change and effect together so each request takes effect once.

### 40 Unique Signature Items for *Crown of Dynasties*

Candidate catalog. Release items with their underlying systems. Begin with essentials such as Peace Shields, resource packs, EXP, Forge materials, and speedups.
1. **Guardian's Seal (Auto-Shield Trap):** Pre-equip before sleeping; automatically pops a 4h Peace Shield after the first incoming attack.
2. **Phantom Banner (Mirage):** Shows fake troop numbers to enemy scouts for 4h.
3. **Weather Horn (Guild Tactical):** Triggers local Fog or Monsoon Rain around the Guild Hive for 2h.
4. **Dynasty Charter (Nation Swap):** Changes your Nation while keeping all Castle progress.
5. **KvK Revival Scroll:** Instantly revives fallen troops after major Kingdom battles.
6. **Mentor Summon Token:** Borrows a Guildmate's Legendary Hero for 1 *Dynasty Siege* or Campaign stage.
7. **Shadow Cloak (Stealth March):** Hides your march line until 30s before impact (countered by high-level Watchtower).
8. **War Drum (Rally Accelerator):** Cuts Guild Rally wait time by 50%.
9. **Scout Hawk (Piercing Recon):** Partially sees through Anti-Scout with approximate troop estimates.
10. **Soul Link Stone (Hero Level Sync):** Syncs 1 newly unlocked hero to your highest-level hero for 24h.
11. **2nd Builder Contract:** Unlocks a 2nd Building Queue for 24h or 7 days.
12. **Royal Ceasefire Pact:** Locks in a mutual 24h in-game Non-Aggression Pact between two Guilds.
13. **Relic Compass:** Spawns a private Ancient Ruin / Mini-Boss near your castle for 1h.
14. **Bounty Warrant ("Wanted Poster"):** Places a Gem/Gold bounty on an aggressive rival for 24h.
15. **Sanctuary Bell:** Instantly recalls all marching and gathering troops to your castle in 1 second.
16. **Festival Lantern:** Lights up the Guild Hive, spawning free Gift Chests and +10% Gathering/Healing speed for 2h.
17. **Merchant Caravan Permit:** Sends an escorted resource convoy to a Guildmate.
18. **Tactical Retrain Scroll:** Temporarily converts 10–20% of one troop type into another for 4h.
19. **Timekeeper's Hourglass:** Pauses active Attack/Defense/Anti-Scout boosts while under a Peace Shield.
20. **Wall Trap Blueprint (Oil Gate / Iron Spikes):** One-time wall trap that damages/stuns the first enemy wave at your gate.
21. **Battle Elixir (Fire Oil / Herbal Tonic):** 1h pre-war consumable (+15% Siege Wall Damage or +15% Wound-to-Hospital rate).
22. **Signal Flare:** Drops a glowing Guild tactical beacon on the World Map for 30m.
23. **Pardon Decree (King's Diplomacy):** Lifts negative Royal Titles or exile penalties.
24. **Monster Lure ("Beast Bait"):** Summons a high-level World Map Monster next to your Guild Hive.
25. **Fortune Incense:** Doubles Gear Material & Guild Gift drops from Monster Hunts for 1h.
26. **Rebirth Scroll (Hero Reset):** Refunds 100% of EXP Tomes & Upgrade Materials from an old hero.
27. **Kingdom Migration Pass ("Border Charter"):** Permanently moves your Castle to another Kingdom (within age/power limits).
28. **Outpost Banner:** Claims a strategic mountain pass or resource zone outside the Guild Hive.
29. **Royal Vault Lock:** Protects 100% of open city resources from looting for 24h.
30. **Triumph Fireworks:** Launches celebratory fireworks over your Castle/Wonder that drop free Gem/Speedup gifts when tapped.
31. **Mercenary Contract:** Summons a temporary NPC Guard Army for 1h without risking your own troops.
32. **Supply Drop Beacon:** Drops a Guild Supply Crate claimable by up to 10 Guildmates.
33. **Chameleon Banner:** Disguises your Castle's Flag & Nameplate style on the map for 4h.
34. **Siege Engineer's Kit:** Instantly restores 50% Castle Wall HP mid-siege (12h cooldown).
35. **Dynasty Tailor Token:** Unlocks cosmetic Hero Skins from events or Battle Passes.

**Additional candidates by feature phase**

36. **Siege Practice Writ (Campaign):** Earn from early Campaign milestones. Opens one optional Dynasty Siege practice run with a trial lineup and no progression rewards.
37. **Guild Muster Notice (Soft launch):** Earn from Guild Help milestones. Officers can post one rally rehearsal or event reminder with an RSVP. It does not launch a march or change combat stats.
38. **Forge Pattern Voucher (Soft launch):** Earn from a first Monster Hunt milestone. Unlocks one selected starter recipe in the Forge. Crafting still requires the listed materials.
39. **Heritage Dossier (Campaign):** Earn by completing the bonus objective on a nation’s Campaign stage. Unlocks one optional cultural codex entry and its illustrated collectible, with no combat bonus.
40. **Wonder Chronicle Seal (Throne War and Chronicle):** Earn by participating in Throne War. Adds one personal contribution entry to the player’s Chronicle, such as a completed reinforcement or objective defense.

**Use rules:** Check eligibility before consuming the item. Failed attempts leave inventory intact. Record consumption and the effect in one transaction so reconnects cannot repeat them. Apply officer permissions and a cooldown to Guild Muster Notice.

---

## 14. Core Kingdom Systems (Phased Release)

### City / Turf Buildings (Up to Level 25 at v1.0; Level 30 in v1.5/v2.0)
- **Unique Core Buildings (1 Each Inside the Walls):**
  - **Castle (Citadel):** Main hub (**v1.0 Launch Max = Level 25:** T2 at Lv. 9, T3 at Lv. 17, T4 at Lv. 25; **v1.5/v2.0 Expansion = Levels 26–30 + T5 Troops** 6–12 months post-launch).
  - **Castle Wall & Gate:** Wall HP, Wall Traps, and Hero Garrison for *Dynasty Siege*.
  - **Watchtower:** Early warning for incoming Scouts/Rallies; counters *Shadow Cloak*.
  - **Academy:** Unlocks the 4 Research Trees.
  - **Forge (Blacksmith):** Crafts and upgrades Commander/Lord Gear & Jewels.
  - **Embassy:** Enables Guild Reinforcements and increases Guild Help capacity.
  - **War Pavilion (Battle Hall):** Increases **Guild Rally capacity**.
  - **Tavern / Throne Hall:** Hero Recruiting, Offline Dispatch, and your **Living 3D Throne Room**.
  - **Vault:** Protects baseline resources from raids.
  - **Market / Trade Post:** Send resources to Guildmates. **Trade Caravans** follow in v1.2.
- **Military & Healing (1–2 Buildings Each — Cleaner Than 10 Duplicate Clones):**
  - **Barracks:** Trains Infantry, Cavalry, and Ranged troops.
  - **Siege Workshop:** Builds Battering Rams, Catapults, and Cannons.
  - **Hospital (Sanctuary):** Wounded troop capacity and healing speed.
- **Outer Resource Plots (12–16 Plots Outside the Wall):** Farms (Food), Lumber Mills (Timber), Quarries (Stone), Ore Mines (Ore), Manors (Gold + Training Speed).
- **City Landmarks & Post-Launch Additions:**
  - **Merchant Harbor / Cargo Ship:** Docks every 6 hours with discounted trades (swap surplus resources for Speedups, Gems, or Hero Fragments).
  - **Kingdom Monument:** View the **Kingdom Chronicle**, **KvK Hall of Fame**, and **Hall of Relics**.
  - **Colosseum Statue (v1.1):** Golden arena statue at the city gate to enter the **5v5 Hero Colosseum**.
  - **Beast Sanctuary (v1.2):** Hatch, feed, and level Guardian Beasts.

### Castle Rebuild & First Troop Training

1. **Claim the siege reward.** The first victory grants 150 Timber and 100 Food to the city balance. Replaying the siege does not grant this reward again.
2. **Rebuild the city.** Repair the Castle and Wall for a combined 50 Timber, activate the Farm and Lumber Mill for 25 Timber each, then open the Barracks for 50 Timber. The advisor guides the player through these steps in order. Tutorial repairs are immediate, and gathering is optional during this sequence.
3. **Train the first troops.** The Barracks unlocks Tier 1 Infantry, Ranged, and Cavalry together. The first order costs 100 Food and trains 10 of each type in one five-second batch. The troops join the city garrison automatically on completion. The guaranteed siege reward covers every required step.
4. **Teach troop counters.** After training, use a practice encounter with loaned squads to demonstrate Infantry beating Ranged, Ranged beating Cavalry, and Cavalry beating Infantry. Practice uses no city resources and causes no persistent losses. The trained troops serve in kingdom marches. Campaign stages use heroes.
5. **Unlock Campaign Chapter 1.** Completion of the first troop batch opens the chosen nation's first Campaign stage. Its first clear grants 100 Hero EXP to the starter hero and 50 Timber to the city. Both rewards are issued once per account for that stage.

**Persistence and retries.** The server saves repair progress, resource balances, training orders, finish times, troop counts, and first-clear records. Charge resources and record each action together. Timers continue while the app is closed. On return, finish any due order once and refresh the player's balances and unlocks. Repeated taps or reconnects must never charge twice, duplicate troops, or grant first-clear rewards again.

**Acceptance criteria.** After the opening siege, a new player can pay for every tutorial repair and train the first batch without gathering or purchasing resources. Verify that closing the app mid-training and reopening after completion places exactly 30 troops in the garrison and opens Chapter 1. Verify that retrying a repair, order, or reward request leaves the balance and progress correct.

### Research / Tech Tree (4 Branches)
1. **Economy:** Resource output, Gathering speed, Construction & Research speed.
2. **Military:** Troop Attack/Defense/HP, Counter bonuses, Unlocking T2/T3/T4/T5 troops.
3. **Monster Hunt:** Energy limit, Hunt damage, Energy recovery, Loot quality.
4. **Siege & Wonder:** Wall defense, Trap strength, Rally capacity, Wonder occupation speed.

### Guild System & Events
- **Structure:** Guild Ranks (R1–R5), Guild Help (cuts build/research timers), Guild Gifts (from purchases & Monster Hunts), Custom Guild Emblem & Hero Chat Stickers.
- **Events:** **Guild Fest** (weekly quest marathon), **Dark Citadel Rallies** (PvE boss forts requiring 2–5 Guildmates), and **Guild Hunting Trap** (*Bear Hunt* style — every 2 days, activate a Boss Trap in the Guild Hive for 30 minutes of fast 5-minute Guild Rallies for Gear Materials & Hero Medals).

### First Guild and Dark Citadel Rally

1. **Create or join a Guild.** Provide a Guild directory, member list, and Leader and Member roles. Leaders manage membership and launch rallies. Members can join rallies, help with upgrades, and use Guild chat with mute and report controls.
2. **Help with city upgrades.** A player can request help for an eligible active upgrade. Each other Guild member can help once per request. Show who helped and the total time saved. Close the request when the upgrade completes.
3. **Open a Dark Citadel rally.** The leader selects one PvE Dark Citadel and sets a departure time. The leader and at least one other member must commit troops. Show the countdown and each participant's contribution. Reserve committed troops and their march slot on joining. If participation is below the minimum at departure, cancel the rally and release the troops and slots.
4. **Resolve the fight and share the result.** The server resolves combat once. Participant reports show the outcome, contributions, and wounded troops. Send wounded troops to the Hospital under the recovery rules. Surviving troops return and release their march slots on arrival. Grant victory rewards once to each eligible participant who departed with the rally.

**Persistence and retries.** Store membership, applied help, rally schedule and participants, reserved troops, battle results, and rewards on the server. Show the current state on reconnect. Retried requests cannot apply duplicate help, duplicate troops or rewards, or resolve the battle again.

**Acceptance criteria.** Two players can join the same Guild, shorten one city upgrade, and complete a Dark Citadel rally. Test reconnection during the countdown and after combat. Verify that survivors and wounded troops are accounted for and each eligible participant receives one reward. Also test cancellation and march slot release when participation falls below the minimum.

**Follow-on features.** Add PvP scouting and Guild reinforcements, then test Throne War for control of the Central Wonder.

### Monetization & VIP System (Fair-Play Focus)
- **VIP (1–15):** Free daily VIP points for login streaks; unlocks extra queues, faster Help, and VIP Shop discounts.
- **Core Revenue:** Monthly **Battle Pass (\$4.99–\$9.99)**, Starter Hero Packs, **Cosmetic Castle/Hero Skins & March Trails**, and **Direct Web Top-Up Store** (*Codashop / UniPin / Xsolla* for SEA e-wallets like GoPay, OVO, DANA, Touch 'n Go) + **Creator Support Codes**.
- **Gem Economy (Sources & Sinks):**
  - *Free Sources:* Daily Quests, Guild Gifts, Monster Hunts, Gem Mines, Colosseum (v1.1), **Royal Gem Bank (Treasure Trove — deposit Gems for 7/14/30 days to earn +20%–50% interest)**, and Events.
  - *Sinks:* VIP Points, Peace Shields, Relocators, Speedups, War Pavilion/Academy upgrade materials, Hero Summon Wheels, and **Labyrinth / Kingdom Tycoon Mini-Games** (spend Star Tokens/Dice from events for Gear Materials & Gem Jackpots).

### Troop Status and Recovery Screen

- Show owned troops by class and tier in the garrison, marching, stationed as reinforcements, returning, wounded, or in the starter recovery queue. Show reserved troops as unavailable and permanent losses in the battle report. Each surviving troop appears in one state at a time.
- Link each march to its target and ETA. Allow recall where the march rules permit, and show the return ETA. Show incoming allied reinforcements separately from troops the player owns.
- At the Hospital, show occupied capacity, queued wounds, available healing, cost, and completion time. The server moves healed troops back to the owner's garrison. When space opens, admit starter overflow in order. For other casualty types, show applicable overflow rules before combat where possible.
- **Acceptance check:** Reconcile troop totals before and after a march, defense, reinforcement return, and heal. Verify overflow admission, interrupted connections, and duplicate recall and heal requests. A retry never charges or moves the same troops twice.

### Mail & Detailed Battle Reports
- **Inbox Tabs:** **System Mail**, **Guild Mail**, **Scout Reports**, and **Battle Reports**.
- **Battle Report Breakdown:** Shows Troops Killed vs. Wounded, Hero Ultimates triggered, Gear/Buff comparison, Resources looted, and a 1-tap **"Share to Guild Chat"** button.

---

## 15. Production, Live-Ops & Growth Systems (v1.0 Launch)

- **Lord Leveling & Talent Tree:** Separate from Hero levels; earn Talent Points for **War** or **Economy** builds with 1-tap Talent Presets.
- **Quests & Offline Idle Chest:** Daily Quests, Turf Story Quests, Achievements, plus passive Tavern Spoils (Gold/EXP/Fragments) collected on login.
- **Cultural Audio & Voiceovers:** Distinct background music per nation (*Gamelan*, *Kompang/Seruling*, *Guzheng*, *Taiko/Shamisen*, *Orchestral Brass*) + 3–5 voice lines per hero.
- **Live-Ops Event Calendar:** Server-driven rotating events (*Solo/Hell Events, Monster Hunt Frenzy, Gathering Rush, Hero Summon Festival*) updated via Nakama JSON without app store patches.
- **Security & Anti-Cheat:** Account binding (**Google Play / Apple ID / Email**), server-side rate limiting, Apple/Google IAP receipt validation, chat moderation.
- **Growth & Localization:** Target phased support for **6 languages (EN, ID, MS, ZH, JA, DE)**, **Low-Spec / Battery-Saver Mode (30 FPS)** for budget Android devices, **Smart Push Notifications** with quiet hours, **Invite-a-Friend** codes, and **Firebase/Grafana Telemetry**.

---

## 16. Post-Launch Feature Roadmap (v1.1 – v3.0 Backlog)

*Keep these out of v1.0 so the team ships on time, then roll them out as major seasonal updates:*

**Priority:** Schedule tactical weather and hero lending after launch. Enable United Dynasty once at least three nations have signature units eligible for rallies. Start soft launch with EN and ID, then add MS, ZH, JA, and DE after localization testing.

### v1.1 — Social & Competitive Update
- **Colosseum (5v5 Hero Arena):** Pure hero-vs-hero PvP ladder rewarding free hourly Gems.
- **1-Tap Chat Auto-Translation:** Seamless communication for multi-nation Guilds.
- **Auto-Join Rallies:** Offline preset squad to auto-join Guild Rallies while sleeping.
- **Historical Hero Bonds:** Passive synergy buffs for deploying related heroes together (e.g., *Gajah Mada + Hayam Wuruk*).
- **Guild Fortress & Alliance Tech:** Shared map Citadel + Guild-wide research donations.

### v1.2 — Beasts, Relics & Simulation Update
- **Guardian Beasts (Mythical Pets — Unlocked via Beast Sanctuary in v1.2):** Hatch and raise nation-themed beasts for Kingdom buffs and war skills:
  - 🇮🇩 **Indonesia:** *Garuda* (Solar Sky Strike + March Speed)
  - 🇲🇾 **Malaysia:** *Naga Tasik Chini* (Tidal Shield + Gold/Trade)
  - 🇨🇳 **China:** *Azure Dragon / Qinglong* (Lightning AoE + Research)
  - 🇯🇵 **Japan:** *Nine-Tailed Kitsune* (Illusion Crit + Ambush)
  - 🇩🇪 **Germany:** *Rhine Griffin* (Iron Dive + Cavalry Charge)
- **Endless Tower ("Trial of Ages"):** Solo 100-floor PvE hero challenge tower.
- **Codes of Law / Royal Decrees:** Active city & Kingdom policies (*Harvest Festival, Martial Law, Scholarly Era*).
- **Hall of Relics & Trade Caravans:** Historical artifact museum + Guild escort trade routes.

### v2.0+ — Mega Expansion Update
- **Leader Capture & Ransom:** Capture defeated enemy Commanders for war buffs or Gold/Gem ransoms.
- **Coastal Ports & Naval Warfare:** Capture sea ports and chokepoints on the World Map.
- **Hero Awakening (Mythic Tier) & Shareable 3D Battle Replays.**
- **Blitz Kingdom Seasons:** 7-day 5x speed mini-seasons where everyone starts equal at Level 1.
- **Mentor & Apprentice Program + Weekly Kingdom Gazette + Returning Player Comeback Event.**
- **90-Hero Roster Expansion:** Roll out the remaining 5 heroes per launch nation + **Thailand, Vietnam, Ottoman/Turkey, and Britain**.

---

## 17. Complete World Map Architecture & Features

### 3-Ring Kingdom Map Layout
- **Outer Ring (Zone 1 — Newcomers & Farming):** Starter Castles, Lv. 1–2 Resource Tiles, Lv. 1–2 Monsters.
- **Middle Ring (Zone 2 — Guild Hives & Chokepoints):** neutral event sites, 4 Outer Sanctums, Mountain Passes, Lv. 3–4 Resources & Monsters.
- **Imperial Ring (Zone 3 — Endgame War):** Lv. 5–6 Rich Tiles, Dark Citadels, Gem Mines, and the **Central Wonder** (transforms into the King's Nation Palace).

**Soft-launch scope:** Castles, resource tiles, monsters, scouting, march lines, coordinates, search, and the Central Wonder. Neutral event forts and player-built Guild Fortresses (v1.1) are separate. Ports, dynamic weather, caravans, and advanced map features follow §16.

### First Gathering, Monster Hunt, and Forge Loop

1. **Open the starter area.** The first Campaign Chapter 1 clear opens a starter area in the outer ring. Provide one Food tile, one Timber tile, one starter monster, and one march slot per player. Unlock the Hospital, Embassy, and Forge at this stage.
2. **Gather resources.** Before dispatch, show travel time, carrying capacity, and expected yield based on the resources remaining at the tile. The server calculates the yield when gathering completes. Credit resources to the city when the troops return. If the tile is depleted by arrival, the troops return and the march slot becomes available again.
3. **Hunt a monster.** Let Pattimura or Parameswara lead available troops. Before dispatch, show difficulty, travel time, and the first-victory reward. After combat, report the result, troops wounded and sent to the Hospital, and loot. Players may retry after their troops recover. Starter hunts record defeated troops as wounded. Hospital overflow enters a starter recovery queue until space opens.
4. **Craft and equip gear.** The first starter-monster victory guarantees one starter Forge Token. The Forge offers one Bronze Bracer recipe that costs one token. Show the material requirement before the hunt. Crafting adds the bracer to inventory. Players can equip it on their starter hero and see it on the character model.

**Persistence and retries.** The server stores deployed troops, march state, finish times, first-victory rewards, material balances, and equipped gear. Allow only one active dispatch per march slot. Reconnecting shows the current state. Retried requests cannot duplicate gathered resources, hunt rewards, crafted gear, or material deductions.

**Acceptance criteria.** After clearing Campaign Chapter 1, a player can send troops to a resource tile, receive the yield when they return, win a Monster Hunt, and craft and equip the Bronze Bracer. Verify that march state and balances remain correct after a disconnect, the first-victory token is granted once, and the bracer stays equipped after reopening the app.

### PvP Scouting, Guild Reinforcements, and Castle Defense

1. **Scout a rival castle.** Show protection status and estimated arrival time before dispatch. The server checks protection again at departure and arrival. Beginner protection, Peace Shields, and post-defeat shields block scouting and attacks. Anti-Scout hides troop estimates and defense details. Record the observation time, estimated troop strength, and visible wall and garrison information in the report. If a shield activates before the scout arrives, report that the scout was blocked and return it without intel.
2. **Reinforce a Guild member.** Show available Embassy capacity, incoming troops, and stationed troops. The server reserves capacity and a march slot at dispatch. Troops defend after arrival and remain owned by the sender. The sender can recall their troops, and the recipient can dismiss stationed troops. If Guild membership changes or capacity is unavailable at arrival, return the troops to their owner. Release the sender's march slot when the troops reach their home city.
3. **Resolve one castle defense.** When the attack arrives, resolve combat using the local defenders and reinforcements already stationed. Process arrivals, recalls, and combat resolution in a consistent server order. Troops still in transit do not take part. Give the attacker, defender, and each reinforcement contributor a report showing the outcome, contributions, and casualties they are allowed to see. Send wounded troops to their owner's Hospital under the recovery rules. Survivors stay stationed until recalled or dismissed, unless a castle defeat forces them to return. Apply the post-defeat shield after combat resolves.

**Persistence and retries.** Store march state, reserved capacity, troop ownership, scout reports, battle outcomes, and casualties on the server. Retried requests cannot duplicate dispatches, returns, casualties, or reports. On reconnect, show troops in transit, stationed, returning, or recovering.

**Acceptance criteria.** An attacker scouts a castle, a Guild member reinforces it, and an attack arrives after the reinforcements are stationed. Verify the timestamped scout report, accurate participant reports, and troop totals after reconnecting and returning the reinforcements. Also test a shield activating mid-scout, Anti-Scout, a full Embassy, and reinforcements arriving after battle.

**Follow-on feature.** Reuse marches, reinforcements, reports, and recovery to test the first Throne War at the Central Wonder.

### PvP Eligibility and Repeat-Attack Protection

- **Eligibility:** Unlock hostile castle actions after Campaign Chapter 1 and entry into the shared Kingdom. New players retain beginner protection while learning gathering and cooperative play. Show the protection end time. Confirm before a player's first outbound scout or attack ends their beginner protection. A rejected dispatch leaves it active.
- **Shield timing:** Active protection blocks hostile scouting and attacks at dispatch and arrival. If protection activates in transit, return the march and report the reason. Once combat resolves, a newly applied shield affects later arrivals only. Show these rules in the dispatch preview.
- **Repeat attacks:** A castle defense loss starts the automatic post-defeat shield immediately after battle settlement. Any later hostile arrival while it is active returns, including queued attacks from the same player or Guild. Keep beginner and post-defeat durations configurable on the server and visible to players. Protection for scheduled war objectives follows the event rules.
- **Acceptance check:** Test protected targets, the first hostile action, a shield activating in transit, and two attacks arriving at the same time. Confirm that the server applies a consistent order, a loss triggers protection once, and blocked marches return with troop counts intact.

### Complete Interactive Map Features
1. **Castles & Territory:**
   - Tap Castles to **Scout, Attack, Rally, Reinforce, Trade**, or view **Peace Shield / Bounty / Chameleon Disguise** status.
   - **Burn & Cooldown VFX:** Smoke/fire animations on defeated castles + visible shield timer.
   - **Guild Territory Borders, Fortresses & Outpost Banners:** Colored borders with territory buffs; Watchtowers that expand vision and warn of incoming marches.
2. **Navigation, Search & Bookmarks:**
   - **Coordinate Jump `(K:1, X:250, Y:480)`:** Clickable coordinates in chat.
   - **1-Tap Radar Search:** Instantly locate nearest **Lv. 1–6 Resource Tiles** or **Lv. 1–5 Monsters** without manual scrolling.
   - **Personal Bookmarks & Guild Pins:** Save favorite farm spots, enemy targets, and Guild R4/R5 shared pins.
3. **Resource, Trade & PvE Spawns:**
   - **Resource Tiles (Lv. 1–6) + Post-War Gem Mines.**
   - **Coastal Sea Ports & Trade Caravans:** Guild trade routes and naval bonuses.
   - **Regional Monsters (Lv. 1–5), Dark Citadels (Boss Forts), Ancient Ruins (Relic Compass),** and **Wandering NPC Merchants**.
   - **Timed Gold Rush / Meteor Spawns** in Zone 2/3 to spark quick skirmishes.
4. **Tactical Combat, Weather & Fog of War:**
   - **Early Fog of War:** Unexplored areas start veiled in mist; Scouts reveal ruins, tribes, and passes.
   - **Terrain & Dynamic Weather:** **Jungle** boosts ambush infantry; **Monsoon Rain** slows Cavalry & buffs Naval; **Day/Night cycle**; **Weather Horns** trigger local Fog/Rain.
   - **Open-Field Marching & Ambush Camps:** Redirect marches mid-way or camp in Jungle tiles; **Hero Icon + Nation Flag** displayed above each march.
   - **Live March Lines & Beacons:** Color-coded lines (Blue = Ally, Red = Enemy, Hidden = *Shadow Cloak*), plus **Guild Signal Flares** & **Triumph Fireworks**.
5. **Multi-Zoom & Multi-Kingdom View:**
   - **Multi-Zoom LOD:** 3D Castles/Armies up close → Strategic Guild Territory & War Heat-Map zoomed out → **Globe / Kingdom List View** for KvK scouting & Migration.
6. **Advanced Tactical & Visual Map Systems:**
   - **3D High-Ground Advantage:** Ranged/Archer squads on hills/cliffs gain **+10% damage & bonus range** over valleys.
   - **Royal Highways (Paved Roads):** Roads linking Ring 1, Ring 2, and the Central Wonder grant **+30% March Speed**.
   - **Destructible / Repairable Bridges:** Sabotage river bridges to delay enemy rallies or repair them for shortcuts.
   - **Neutral Tribes & Villages:** Hidden in Fog of War; Scouts discover them for free Tech, Troops, or Lore.
   - **Tameable World Bosses (Behemoth Lairs):** Giant raid bosses (*Leviathan, Volcanic Garuda*) requiring 10+ Guildmates live; defeated bosses can be summoned once during **Throne War**.
   - **Captureable Buff Shrines (Obelisks):** Hold altars (*Shrine of Wisdom, Shrine of Valor*) for 8-hour Guild buffs.
   - **24-Hour Weather Forecast & Live Map Clash HUD:** Upcoming Monsoon/Fog alerts + tap any ongoing clash to see live HP bars and Hero Ultimates firing.
   - **Dynamic Cultural Territory Style:** Captured Zones adopt the winning Guild Leader's Nation banners, lanterns, and guard towers.
   - **Smart Auto-Gather Queue, Castle Badges/Emotes & Territory Timelapse Replay:** Automated gathering for VIP/Pass, on-map Trophy Statues/"Recruiting!" bubbles, and a 10-second border timelapse in the Kingdom Chronicle.

---

## 18. Admin, Player Support & Long-Term Server Health

- **GM / Admin Live-Ops Console:** Send **System Compensation Mail** (e.g., *"Maintenance Gift: 500 Gems"*), inspect battle logs for bug reports, refund lost items, and mute/ban cheaters.
- **1-Tap In-Game Support Ticket:** A **"Support / Report Bug"** button in Settings that automatically attaches **User ID, Kingdom #, Device Model, and App Version**.
- **Chat Moderation & Auto-Mute:** Tap any chat message to **Block/Report**; automated spam filters mute bots advertising illegal third-party top-ups.
- **Kingdom Merge System:** After 6–12 months, smoothly merge two aging Kingdoms into one active server so veteran players always have allies and rivals.

---

## 19. v1.0 Launch Executive Checklist (7 Pillars)

1. **Platforms:** Landscape Android and iOS, with persistent accounts and progress. Steam follows mobile launch.
2. **Heroes and onboarding:** Target five nations and 25 heroes (18 free and 7 premium in the proposed acquisition plan). Start with Indonesia and Malaysia, active Dynasty Siege, castle rebuilding, and Campaign.
3. **City and combat:** Buildings, research, three core troop classes, Monster Hunt gear, battle reports, Hospital, and shields.
4. **Kingdom and guilds:** A three-ring map, search, gathering, scouting, marches, Help, reinforcements, and Dark Citadel rallies.
5. **War:** Throne War and the Central Wonder transformation. Weekly Fortress War and KvK unlock under the §8 criteria.
6. **Economy:** Cosmetics at release, with purchase validation. Schedule hero packs, VIP, Battle Pass, web top-up, and additional items after relevant testing.
7. **Operations:** Account recovery, player support, moderation, battle logs, crash telemetry, localization, and a 30 FPS mode for lower-spec phones.

---

## 20. Competitive Feature Add-Ons (2026 Market Requirements)

The base plan already matches or exceeds the launch scope of incumbent 4X titles. In 2026 the genre leaders — *Last War: Survival* and *Whiteout Survival* — win on three levers: an **ad-scalable acquisition minigame**, a **hybrid-casual short-session loop**, and a **disciplined live-ops and economy machine**. Strategy/4X is the only mobile genre growing across revenue, downloads, and time spent (roughly US$20B IAP in 2025), but that growth is concentrated in a few titles. The following are **additions** to close those gaps. Build them in priority order; item #1 is the single highest-impact change and the one to spec, prototype, and test first.

### 20.1 Priority Add List

| # | Feature | Why it matters | Phase |
| :--- | :--- | :--- | :--- |
| 1 | Scalable Dynasty Siege Minigame | Doubles as top-of-funnel ad creative and a permanent mode; in the genre leaders a comparable minigame drives more than half of UA impression volume | v1.0 |
| 2 | 3-Minute Short-Session Loop | Gives players a meaningful action without waiting on timers; lifts D1/D7 | v1.0 |
| 3 | Share / Viral Layer | Enables organic SEA growth on TikTok, WhatsApp, and Discord | v1.0 |
| 4 | Live-Ops Engine | Battle Pass, seasonal meta, weekly events, remote config, A/B offers, economy dashboard | v1.0 |
| 5 | Hero Banner / Gacha System | Steady hero monetization and a content drip with a pity system | v1.0 |
| 6 | Monetization Ladder | First-purchase, monthly card, Battle Pass, hero packs with fair-play guardrails | v1.0 |
| 7 | Quick Competitive PvP (5v5 Arena) | The "fight now" button for streamers and whales; promote from v1.1 | v1.0 |
| 8 | SEA Localization Depth | ID + MS + VI + TH + PH (Tagalog) at launch for the core SEA niche | Soft launch |
| 9 | Anti-Cheat + Fraud | World-map bots, RMT / third-party top-up fraud, anomaly detection | v1.0 |
| 10 | Low-End Performance Budget | Download-on-demand, sub-1 GB install, 30 FPS, low-RAM presets | v1.0 |

### 20.2 Spec — #1 Scalable Dynasty Siege Minigame

**Purpose.** Turn the opening *Dynasty Siege* from a tutorial into the game's top-of-funnel growth engine and a permanent mode. The same system must do double duty as both the sellable hook and a mode players return to daily.

**Core loop.**
- 30–60 second rounds: 3–5 enemy waves ending in a boss; win by killing the boss while the gate still stands.
- Reuse the hero-positioning and aimed-Ultimate controls from Dynasty Siege; no new control scheme.
- One tap to restart; no resource cost for practice or ad-driven sessions.

**Variant system (the scalability).** All rounds are data-driven from a `siege_variants.json` config (wave composition, terrain, hero restrictions, win condition). Ship one new variant per week through Nakama remote config with no app-store patch. Each variant is an ad-creative seed.

**Modes.**
- **Story Siege:** the existing campaign and tutorial battles.
- **Daily Siege Challenge:** one rotating variant per day with a small first-clear reward.
- **Endless Siege:** escalating waves for a leaderboard and personal best.

**Ad-creative hooks.** Record vertical 9:16 gameplay from variants; use "can you beat this?" challenge framing; keep runs under 45 seconds so they cut cleanly into short-form video.

**KPIs.** First-session siege completion ≥ 80%; Daily Siege participation ≥ 40% of DAU; one shipped variant per week; variant-level ad CTR tracked.

**Acceptance criteria.** A new player wins the opening siege and can immediately replay a Daily variant without spending resources; the server records first-clear rewards once per account; adding a variant requires only a config change, not a client update.

### 20.3 Brief Specs — Additions #2–#10

2. **3-Minute Short-Session Loop.** A one-tap entry point (Daily Siege, a quick arena match, or a single town decision) that gives a meaningful action within three minutes without waiting on construction timers. Measured by short-session DAU and D1/D7 lift.
3. **Share / Viral Layer.** Auto-generated share cards and clips: hero-pull reveals, top war-report cards, 15-second siege highlights, and a referral loop with real rewards. One-tap share to TikTok, WhatsApp, and Discord. Required to convert the SEA historical niche into organic reach.
4. **Live-Ops Engine.** Battle Pass (free + paid tracks), a seasonal chapter meta, weekly rotating events, server-side remote config, offer A/B testing, and an economy dashboard (sources and sinks, ARPDAU, payer mix). Run a weekly cadence, not a monthly one.
5. **Hero Banner / Gacha System.** Banners with a transparent pity counter and a guaranteed Legendary on a hard pity cap, plus a steady release drip (one banner every 1–2 weeks).
6. **Monetization Ladder.** Sequence offers: first-purchase pack → monthly card → Battle Pass → hero packs → cosmetic skins. Keep the §10 fair-play guardrails (earnable PvP counters, Hospital and revival) so spending accelerates progress instead of gating it.
7. **Quick Competitive PvP — 5v5 Hero Arena.** Promote from v1.1 to launch as the "fight now" button: pure hero-vs-hero, no permanent troop loss, streamable and wallet-friendly for high spenders.
8. **SEA Localization Depth.** Ship ID, MS, VI, TH, and PH (Tagalog) at soft launch, not after. The SEA historical niche is the core differentiator and must be marketed in local languages from day one.
9. **Anti-Cheat + Fraud.** World-map bot detection, RMT and third-party top-up fraud detection, server-side rate limiting, and anomaly review tools in the GM console.
10. **Low-End Performance Budget.** Addressables download-on-demand, sub-1 GB initial install, a 30 FPS battery-saver preset, and low-RAM texture quality tiers for mid-range Android.

### 20.4 KPI Targets

| Metric | Target |
| :--- | :--- |
| Tutorial / first-session siege completion | ≥ 80% |
| D1 retention | ≥ 40% |
| D7 retention | 12–15% |
| D30 retention | 6–8% |
| Time to first purchase | ≤ 72h (directional) |
| Daily Siege participation | ≥ 40% of DAU |

These are targets, not benchmarks to copy: model ARPDAU from projected LTV and observed payback rather than borrowing a competitor figure.

### 20.5 Guardrails

- **Build #1 before anything else.** The minigame is the growth engine; polish it before widening the feature set.
- **Do not add features without cutting.** The §16 backlog stays intact for later seasons; keep the §19 launch scope disciplined. A small team that ships one polished signature system beats one that ships many shallow ones.

---

### 20.6 Features from the Lords Mobile and Kingshot Comparison

Ship the first three features in soft launch. Test Guild Credits once Guild activity is stable, and open royal appointments after Throne War is validated.

#### Battle Planner and March Presets (soft launch)

- Save named hero, formation, and troop presets for gathering, Monster Hunts, rallies, and defense. Flag heroes or troops already in use and show substitutions before confirmation. The server validates availability and capacity again at dispatch.
- Give one actionable hint using information available to the player. Label old or incomplete scout reports and keep hidden defense information private. After battle, show factors supported by the combat record, such as counters, hero buffs, walls, or reinforcements, and one adjustment to try.
- **Acceptance check:** Replay the counter tutorial with a different formation or troop mix and verify the result explanation. Load a preset with a hero already marching and verify that the player can fix the lineup before dispatch.

#### Guild Operations Board (soft launch)

- Add an Event Hub Guild tab with pinned rallies, Guild rules, officer announcements, RSVPs, and contribution history. Display the Event Hub's local times and rally status. Link to the same rally or map target.
- Leaders and authorized officers can pin and update announcements. Members see permitted RSVP status and their contribution history. Route Guild Muster Notice posts through the same board.
- **Acceptance check:** An officer can pin a rally, a member can find it and RSVP, and a cancelled rally stays marked after reconnecting. Verify that members without permission cannot edit the notice.

#### Timer Breakdown and Queue Shortcuts (soft launch)

- For building, research, training, and healing, show base time, applied research and Guild Help reductions, and server-calculated time remaining. The city summary opens the relevant queue. Apply the same rules to previews and started actions.
- **Acceptance check:** Apply Guild Help and verify the reduction and time remaining against the queue. Reopen the game and confirm the countdown and completion state are still correct.

#### Guild Credits and Guild Shop (after soft launch)

- Award Guild Credits for valid upgrade Help and participation in rallies that depart. Enforce a server-side cap per period and show progress toward it. Start the shop with banners, profile decorations, and starter Forge materials. Bind balances to the account and require Guild membership to use the shop.
- **Acceptance check:** The same Help or rally participation grants credit once. The period cap applies, a retried purchase does not charge twice, and redemption history survives reconnects.

#### Royal Appointment Schedule (after Throne War validation)

- Let the King and authorized officers manage appointment windows in the Event Hub. Players see eligibility, local times, buff duration, and application status. Start with construction, research, and healing roles. Reject overlapping slots for the same role and overlapping active roles for the same player.
- **Acceptance check:** Apply from two time zones, reject conflicting bookings, activate buffs only in their assigned windows, and clear unstarted appointments when the reign changes.

**References:** [Kingshot formations, rallies, alliance rules, and timers](https://www.centurygames.com/kingshot-december-update/) · [Lords Mobile troop composition](https://lordsmobile.igg.com/project/game_tool/index.php?action=tianbingplan&lang=deu) · [Lords Mobile Guild Pins](https://lordsmobile.igg.com/project/game_tool/index.php?action=news_content&en_id=5833&g_id=) · [Lords Mobile Guild Coins](https://lordsmobile.igg.com/jp_new/news_content.php?aid=8233) · [Kingshot.net appointment planner](https://kingshot.net/appointment-planner)

## 21. Complete Game Feature Checklist

Use this list to track implementation. Sections 1–20 contain detailed rules and dependencies. Check a feature only after it runs in a playable build and meets its acceptance criteria.

### First playable

- [ ] **Opening and onboarding.** Skippable Shattered Crown intro, nation choice, a guided objective path through the first Guild rally, and clear victory and retry screens.
- [ ] **Starter heroes.** Pattimura and Parameswara, hero stats and distinct aimed Ultimates, trial Legendary after the core tutorial works, and starter/full-gear art references.
- [ ] **Dynasty Siege.** One fortress map, selectable hero positions, enemy waves, boss, gate health, and a one-time victory reward.
- [ ] **Castle rebuilding.** Castle, Wall, Barracks, Farm, and Lumber Mill, funded by the opening reward.
- [ ] **Troop training.** One initial training order, Infantry/Ranged/Cavalry counters, automatic garrison delivery, and a practice encounter without permanent losses.
- [ ] **Campaign Chapter 1.** One stage per starter nation, dialogue, hero formations and Ultimates, first-clear EXP and Timber, replay, and the Heritage Dossier bonus objective.
- [ ] **Account and save.** Sign-in, server-authoritative progress, resources and timers, resume after disconnects, and one-time rewards.

### Multiplayer soft launch

- [ ] **Three-ring Kingdom.** Starter areas, Guild zones and chokepoints, the Imperial ring, and the Central Wonder. Add zoom, coordinate links, search, bookmarks, Guild pins, and visible march lines.
- [ ] **Marches and gathering.** Troop selection, travel previews, Food and Timber tiles, carrying capacity, tile depletion, return, and recall.
- [ ] **Monster Hunt and Forge.** Starter monster, loot and wounds, guaranteed first Forge Token, Bronze Bracer recipe, gear equip, and a visible equipment change.
- [ ] **Inventory.** Materials, gear, Peace Shields, Resource Packs, and March Recall where enabled. Show costs, effects, availability, and failed-use feedback.
- [ ] **Guilds.** Create, join, leave, directory, member roles and permissions, chat, moderation, Help, and contribution records.
- [ ] **Dark Citadel.** Shared PvE rally, scheduled departure, troop reservations, minimum participation, cancellation, reports, recovery, and rewards.
- [ ] **PvP scouting and defense.** Watchtower, scout reports, Anti-Scout, shield checks and repeat-attack protection, castle battles, Embassy reinforcements, and returning troops.
- [ ] **Recovery and reports.** Troop status screen, Hospital, starter overflow queue, beginner and post-defeat protection, system and Guild mail, and scout and combat reports.
- [ ] **First Throne War.** An Event Hub shows local schedules, registration, live scores, and rewards. Two Guilds contest one Central Wonder with occupation scoring, tie handling, troop settlement, cosmetic rewards, and a nation-themed Wonder transformation (castle skin, banners, crest on the shared model).

- [ ] **Battle Planner.** March presets, tactical hints, and battle explanations.
- [ ] **Guild Operations Board.** Pinned rallies, rules, notices, RSVPs, and contributions.
- [ ] **Timer breakdown.** Base time, reductions, and queue shortcuts.

### Public v1.0

- [ ] **Nations and heroes.** Indonesia, Malaysia, China, Japan, and Germany. Target 25 heroes, with 18 earnable and 7 proposed premium. Include acquisition, leveling, stars, skills, army and city passives, Might, lore, original art, and cultural audio.
- [ ] **City progression.** Castle through level 25, walls and garrison, Watchtower, resource plots and Vault, Barracks, Siege Workshop, Hospital, Academy, Forge, Embassy, War Pavilion, Tavern, Market, and Kingdom Monument.
- [ ] **Research and combat progression.** Economy, Military, Monster Hunt, and Siege/Wonder research. Troop tiers through T4, siege and support specialists, Lord Talents, gear rarity, crafting, and presets.
- [ ] **Campaign and daily play.** Nation chapters, hero lore, story and daily quests, achievements, offline rewards, and a rotating event calendar.
- [ ] **Guild progression.** Guild ranks, gifts, emblem, rally capacity, Guild Fest, and Dark Citadel progression. Enable United Dynasty once three nations have rally-eligible signature units.
- [ ] **Kingdom objectives.** Throne War, Wonder transformation, occupation scoring, Kingdom Chronicle, and leaderboards. Expand to Outer Sanctums, royal titles, and blessings after validating the first format.
- [ ] **Economy and shop.** Resource and gem sources and sinks, cosmetic skins and march trails, purchase validation, and fair-play tests for proposed passes, VIP, hero packs, and convenience items.
- [ ] **Mobile experience.** Android and iOS landscape builds, low-spec 30 FPS mode, localized text and subtitles, notification settings and quiet hours, readable map and combat feedback, and account recovery. Start soft launch in EN and ID, then add MS, ZH, JA, and DE after testing.
- [ ] **Operations.** Server-authoritative timers and combat, reconnect and reward consistency, moderation and player reports, crash telemetry, GM console, battle and economy logs, player support, server-driven events, and load and recovery tests.

### Competitive add-ons (2026 market)

- [ ] **Scalable Dynasty Siege minigame.** Permanent mode with 30–60s rounds, a data-driven `siege_variants.json`, Daily and Endless modes, one shipped variant per week, and ad-creative capture. See §20.2.
- [ ] **3-minute short-session loop.** One-tap entry (Daily Siege, quick arena, or a town decision) that gives a meaningful action within three minutes without waiting on timers.
- [ ] **Share / viral layer.** Auto-generated hero-pull reveals, war-report cards, and 15-second siege highlights, plus a referral loop with real rewards and one-tap share to TikTok, WhatsApp, and Discord.
- [ ] **Live-ops engine.** Battle Pass, seasonal chapter meta, weekly rotating events, remote config, offer A/B testing, and an economy dashboard.
- [ ] **Hero banner / gacha.** Banners with a transparent pity counter, guaranteed Legendary pity cap, and a steady release drip.
- [ ] **Monetization ladder.** First-purchase pack, monthly card, Battle Pass, hero packs, and cosmetic skins, with fair-play guardrails intact.
- [ ] **Quick competitive PvP.** 5v5 Hero Arena with no permanent troop loss, promoted from v1.1 to launch.
- [ ] **SEA localization depth.** ID, MS, VI, TH, and PH (Tagalog) localized at soft launch.
- [ ] **Anti-cheat and fraud.** World-map bot detection, RMT and third-party top-up fraud detection, rate limiting, and GM anomaly tools.
- [ ] **Low-end performance budget.** Download-on-demand, sub-1 GB install, 30 FPS preset, and low-RAM texture tiers.

### Post-launch seasons and expansions

- [ ] **Weekly Fortress War and two-Kingdom KvK.** Neutral forts, server matchmaking, preparation scoring, battle objectives, anti-point-trading, auto-return, revival, and contribution rewards.
- [ ] **Larger war modes.** Tri-Realm War, Grand Emperor War, Guild War Arena, Nations Cup, Naval Armada, equalized championship, Blood Moon, and NPC Imperial Invasion.

---

## 22. UI Kit Standard (One Template)

Binding for every screen and every nation. A mockup or build that breaks a rule here is rejected, not adjusted. §5 states the policy; this section is the specification. Approved visual references: the City HUD key art in `Assets/UI`, and the kit-conformant canonical mockup `Assets/UI-V2/CITY_HUD_v3_approved.png` (chat bottom-left above the dock, single Kingdom War chip, WORLD dock slot, at most two non-chat badges, time/kingdom/Settings row, MARCH slot).

### 22.1 Component Inventory and States
| Component | Required states | Rule |
| :--- | :--- | :--- |
| Panel / frame | default, modal, locked | One gold bevelled frame language. No blue, gem, or alternate frames. |
| Button | primary, secondary, danger, disabled, pressed | Primary = gold fill; secondary = dark bezel + gold rim; danger = crimson trim. |
| Tab | active, inactive, locked, alert | The same tab component on every screen. |
| Badge | alert dot, count, claimable | At most two alert badges visible at once. |
| Resource pill | normal, capped, full | Icon + value + optional "+"; show caps and timers when relevant. |
| Progress bar | determinate, indeterminate, complete | Percent lives inside a bar, never as "(34%)" text alone. |
| Quest tracker | active, blocked, completed | Anchored above the dock, center. |
| Chat widget | preview, badge, expanded overlay | Persistent on every screen; unread count badge; never hidden (§22.2). |
| Dock | normal, alert, locked | One dock only. Never two floating nav groups. |
| Modal / tooltip / toast | standard sizes and durations | Toasts: error, success, info only. |

### 22.2 Layout Grid, Safe Areas, and Type
- **Reference frame:** 1920×1080 landscape (16:9). Author every screen at this size; scale through one Canvas Scaler setup.
- **Safe area:** 48 px margin at 1080p; one SafeArea component handles notches and rounded corners. No interactive element outside it.
- **HUD anchors (fixed, never relocated between screens):** profile/power plate top-left; notifications top-center; resources and event icons top-right; chat bottom-left above the dock, with march/troop slots directly to its right on the same baseline; quest tracker bottom-center above the dock; dock bottom; minimap bottom-right in City and World.
- **Persistent chat:** the chat widget stays visible on **every** screen — Lords Mobile-style, anchored bottom-left above the dock. Standard screens show a compact two-line preview with the unread badge; battle, siege, dialogue, full-bleed hero detail/showcase, and other immersive screens collapse it to a badge-only button at the same anchor. It is never removed, never relocated, and never covers primary actions or combat controls. Tapping it opens the chat overlay from any screen and returns to the same screen on close. The unread count is a status badge and does not count toward the two-alert limit.
- **Fonts:** two maximum — one display face for titles, one UI face for everything else. All text through TextMeshPro; text is never baked into art.
- **Type at 1080p:** headers ≥ 34 px, body ≥ 24 px, labels ≥ 26 px, numbers ≥ 28 px. Line height 1.2.
- **Tap targets:** ≥ 96×96 px at 1080p (≈ 44–48 dp).
- **Localization budget:** +35% width for ID/DE, native metrics for ZH/JA; auto-fit with a hard minimum; numbers never truncate.

### 22.3 Color, Rarity, and Frame Tokens
| Token | Value | Use |
| :--- | :--- | :--- |
| Surface | `#0E1116` | Panels, dock, modal backs |
| Frame | `#D4AF37` | Primary gold borders and trim |
| Text primary | `#F0E6D2` | Labels, values |
| Text muted | cream at 70% | Secondary lines, chat preview |
| Text disabled | cream at 40% | Locked states |
| Alert | `#D64545` | Badges and error trim only |
| Nation accent | one hue per nation | Header banner motif and trim only |

Rarity colors follow §5 (White → Green → Blue → Purple → Gold → Red) and are never reused for state colors. Nation switching swaps exactly three tokens — crest sprite, header banner motif, accent hue — and nothing else. Select-screen art slots: §22.8.

### 22.4 Mandatory HUD Elements (Every Nation)
- Profile plate combining portrait, name, Might/power, VIP, and alliance tag.
- Time, server/kingdom ID, and Settings entry.
- Resources with caps and production timers.
- **World Map entry in the primary dock slot** — City is the current screen, not a button.
- Building level plates and production/upgrade timer bubbles in the City.
- March/troop slots.
- Persistent chat widget on every screen, anchored bottom-left above the dock: preview with unread badge on standard screens, badge-only on immersive and full-bleed hero detail/showcase screens; tapping opens the chat overlay. March/troop slots sit directly to its right on the same baseline.
- At most two simultaneous alert/CTA badges across the HUD.

### 22.5 Forbidden Patterns
- Duplicate feature labels (for example, two "Kingdom War" chips).
- A primary dock slot that does nothing in context (for example, "CITY" while in the City).
- More than two alert/CTA badges at once.
- Unlabeled buff or status bars.
- Hiding or removing the chat widget on any screen, or letting it cover primary actions and combat controls.
- Text below the §22.2 minimum or baked into art.
- Mixed icon kits (flat line, engraved gold, blue gem) or two nav groups.
- Placeholder-quality minimaps or icons presented for review.

### 22.6 Screen Inventory (v1.0)
| Screen | Required kit components |
| :--- | :--- |
| City | HUD plate, resources, dock, quest tracker, chat strip, minimap, building bubbles |
| World Map | map HUD, zoom, coordinate jump, march slots, minimap |
| Campaign | chapter map, stage panel, battle HUD, results |
| Heroes | roster grid, hero detail, gear slots, skills, stars |
| Bag | inventory grid, item detail, use/confirm |
| Guild | directory, member list, roles, chat, Help |
| Guild Ops | board, pins, RSVP, contributions |
| Shop | offer cards, currencies, purchase confirm |
| Mail / Reports | inbox, report detail, battle summary |
| Events / Event Hub | schedule, registration, live score, results |
| Throne War / KvK | live score HUD, target panel, truce and shield states |
| Rally | join/leave, reservations, countdown |
| Hospital / Recovery | capacity, queue, heal confirm |
| Research | tech tree, prerequisites, queue |
| Settings | audio, language, notifications, account |

A new screen must be added to this table in the same change that introduces it. Every screen carries the persistent chat widget (§22.2); the table lists only screen-specific components.

### 22.7 Enforcement
- **One kit in-engine:** a single Unity theme asset (TMP styles, color tokens, sprite atlas) plus one prefab library. Screens compose only from kit prefabs; no screen-local button or frame prefabs.
- **Review gate:** every mockup and PR is checked against §22.1–22.6; failures are rejected, not waived. A screen mockup without the chat widget in one of its two states is rejected.
- **Release gate (plan.md package 27):** verify EN and ID on phone at 1080p and 720p — AA contrast, minimum type, safe areas, ≤ 2 alert badges, one frame language, World Map entry present, no baked text.
- **Prompt source:** `hero-build-prompts.md` derives its style block from this section. If a prompt and §22 disagree, §22 wins.
- **Change control:** edits to §22 must land in both the EN and ID docs in the same change.

### 22.8 Nation Differentiation Standard (Select Screen vs. In-Game)
One kit does not mean one look — but differentiation is deliberately minimal: **the starter hero and the castle identity carry the nation**; everything else is the shared kit.

**Allowed to differ per nation:**
| Layer | Nation select | In-game HUD |
| :--- | :--- | :--- |
| Starter hero (portrait, name, role) | Required — the main differentiator | Hero roster only |
| Castle identity (skin, banners, crest on the shared castle model) | Required — previewed on the select screen | City castle only |
| Crest / emblem | Required | Profile plate only |
| Header banner motif | Yes | Top-bar header only |
| Accent hue (one per nation) | Ribbons, selected glow, trim | Trim and selected states only |
| Nation name + one-line tagline | Yes, localized | No |
| Key art / backdrop | Optional — may ship after v1.0 | Not allowed |
| Hero trio / signature unit art | Optional | No |

**Must stay identical:** layout grid, card and button sizes, panel and frame style, fonts and type scale, icon kit, states, and motion.

**Accent hues (trim and selection only; frame gold `#D4AF37` is never tinted):**
| Nation | Accent |
| :--- | :--- |
| 🇮🇩 Indonesia | Crimson `#C0392B` |
| 🇲🇾 Malaysia | Royal Blue `#2B5D9B` |
| 🇨🇳 China | Jade `#2E7D5B` |
| 🇯🇵 Japan | Indigo `#3F4E8C` |
| 🇩🇪 Germany | Steel `#8FA0B3` |

**Rules:**
- At launch, the required per-nation content is the starter hero and the castle identity. Everything else ships on the shared kit.
- Castle identity is a cosmetic layer — skin, banners, crest, palette — on the shared castle model. No nation-specific architecture meshes.
- Crest and accent hue stay because they cost one sprite and one color and keep nations recognizable in the HUD.
- The select screen keeps the same grid and components as every other screen; only art slots and the three tokens change.
- Key art, backdrop, and hero-trio art are optional enhancements; they never change layout or components.
- A new nation ships starter hero art, a castle skin, a crest, and an accent hue — never a new panel, frame, or font.
- A mockup that adds nation-specific panels, frames, or fonts is rejected.
- [ ] **Guild and hero social systems.** Player-built Guild Fortress, Alliance Tech, chat translation, auto-join rallies, hero lending and mentorship, and historical hero bonds.
- [ ] **Advanced map tactics.** Fog of war, terrain and weather, roads and high ground, repairable bridges, outposts, shrines, neutral tribes, world bosses, aquatic routes, trade caravans, and tactical overlays.
- [ ] **PvE and collection.** Hero Colosseum PvP, Guardian Beasts, Trial of Ages, relics and museum, cultural festivals, Royal Decrees, and Living Throne Room.
- [ ] **Progression and world expansion.** Castle levels 26–30 and T5, Hero Awakening, capture and ransom, combat replays, Blitz Kingdoms, returning-player events, and a Kingdom Gazette. Expand toward 90 heroes and nine nations.
- [ ] **Items and commerce.** Roll out the 40-item candidate catalog with its dependent systems. Review usage and economy impact before enabling additional speedups, web top-up, and creator codes.
- [ ] **Platform and Kingdom health.** Steam, cross-play and cross-save, migration, Kingdom merges, and infrastructure scaling as realm populations warrant.
- [ ] **Guild Credits and Guild Shop.** Capped contribution rewards and redemption history.
- [ ] **Royal appointment schedule.** Applications, officer permissions, and timed buffs after Throne War validation.
