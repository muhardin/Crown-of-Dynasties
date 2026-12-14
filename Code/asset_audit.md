# Asset audit: does the game match the art in the repo?

Checked on 2026-12-14 against `Code/client/Assets` (what Unity builds) and `Assets/` at the repo root (Surya's art and mockup folder). The script used reads every `Resources.Load`, `UIKit.Picture`, audio `Effect`/`Track` name and every guid in scenes, prefabs and assets.

## 1. Broken references: none

- Every `Art/...` path in code exists in `Resources/Art` with the same name and case.
- Every audio effect and music track name the code plays exists in `Resources/Audio`.
- Every other `Resources.Load` path exists.
- No `.meta` file without its asset, no asset without its `.meta`, no duplicate guids.
- Guids that point nowhere appear only in two URP package files (`UniversalRenderPipelineGlobalSettings.asset`, `DefaultVolumeProfile.asset`). Those point into the URP package itself and are fine.
- Three scripts from PR #1 had no `.meta` file (`GameFlow.Blitz.cs`, `KingdomScreen.Expansion.cs`, `ExpansionModels.cs`). Unity would make new ones with new guids on each Mac; they are now committed.

Fonts: the game uses Unity's built-in `LegacyRuntime.ttf` only, so there is no font file to miss. The TextMesh Pro sample fonts in `TextMesh Pro/` are unused. Animations: there are no `.anim` or Animator assets; all motion is in code.

## 2. What the new features draw

| Feature | How it is drawn | Art needed? |
|---|---|---|
| Terrain in battle | Text on the target card and the Field panel ("Forest: Infantry +10%, Cavalry -10%"). The battle ground is still `frontier-world-terrain.png`, tinted. | Optional: one ground painting per terrain (forest, hills, marsh, desert, river) would make it visible in the fight. |
| Harbours and sea routes | Drawn in code: a pier, a sail and the harbour name on the world map; sea marches use the same dotted route line. | Optional: a harbour stamp and a ship icon. |
| Trial Legendary hero | Uses the shared hero card with no portrait (same as 88 other heroes). | Yes, see section 3. |
| Field > Sea, Field > Bounty, Adventure > Throne, Adventure > Blitz tabs | Code-drawn panels in the shared gold frame style. | No art is required for them to work. |

## 3. Missing art and audio (only Surya can supply)

| What | Have | Missing |
|---|---|---|
| Hero portraits (`UI/Portraits.cs`, used in dialogue and nation select) | Pattimura, Parameswara, Hang Tuah (new: face cropped from his character sheet) | 87 heroes. The face falls back to a framed initial. |
| Hero full art (`hero-<id>-full.png`) | Pattimura, Parameswara | 88 heroes |
| Hero voice lines (`<heroId>-start/deploy/escort/ultimate`) | Pattimura, Parameswara | 88 heroes. The game stays silent for 2.5 s then goes on. |
| Trial Legendary art | Hang Tuah's face only | Gajah Mada (used by Indonesia, Thailand, Vietnam, Turkey, Britain), Hang Tuah (Malaysia), Lu Bu (China), Oda Nobunaga (Japan), Charlemagne (Germany). These are the first Legendaries a new player sees, so they matter most. |
| Castle music | `castle-indonesia`, `castle-malaysia` | China, Japan, Germany, Thailand, Vietnam, Turkey, Britain play the Indonesia track. |
| City painting with no UI baked in | `melaka-city-interior.png` | A clean city painting to match `UI-V2/CITY_HUD_v3_approved.png` (noted earlier in README). |

Hang Tuah's character sheet uses the same layout as Pattimura's, so his face is now cropped from it. The easiest way to add a hero is the same: one 1536x1024 sheet with "No Gear" on the left and "Complete Gear" on the right, face in the top right. A full-body cut-out (`hero-<id>-full.png`) is the other half.

Suggested order: the 5 trial Legendaries, then the 7 other starters (Qin Shi Huang, Toyotomi Hideyoshi, Siegfried, King Ramkhamhaeng, Le Loi, Osman I, King Arthur), then the rest.

## 4. In Unity but never used

These five files in `Resources/Art` are loaded by nothing in code and referenced by no scene. They add to the build size. They can stay as references or move out of `Resources`:

- `crown-of-dynasties-logo.png`, `crown-of-dynasties-logo-v2.png` (the splash uses `splash-loading.jpg`)
- `guild-hive-overview.png`, `guild-hive-tactical-view.png`
- `majapahit-castle-level-25.png`

## 5. In `Assets/` but not in Unity

- `dark-citadel-rally.png`, `frontier-fortress-dynasty-siege.png`, `starter-kingdom-outer-ring.png`: could become the Citadel rally, Dynasty Siege and starter-ring loading pictures.
- `crown-of-dynasties-logo-transparent.png`: now used by the web shop page (`Code/web/public/logo.png`, a smaller copy).
- `mockups/cod-worldmap-{china,indonesia,malaysia}.png`, `the_water_is_too_big_*.jpg`, `Strategy_game_world_map_mockup_*.jpg`: world map references. The map is painted from `frontier-world-terrain.png` plus code.
- `indonesia-heroes-2d.html`, `malaysia-heroes-3d.html`: hero showcase pages, not game assets.
- `UI/WhatsApp Video 2026-12-10 at 12.20.26.mp4`: reference video.

## 6. UI mockups and the screens that exist

The mockups are matched by style (gold frames, glossy buttons, navy title banner, drawn in `HudArt`), not by pixel. Each one has a working screen:

| Mockup | Screen in the game |
|---|---|
| City / CITY_HUD_v3_approved | City HUD (`KingdomScreen.Hud`, `HudArt.CityHud`) |
| World map (several) | World map (`KingdomMapView`) |
| Shop, create_page_SHOP | Shop tabs (`KingdomScreen.LiveOps`) |
| Guild page, guild member, guild tech, guild shop | Guild tabs: members, progress (Alliance Tech), shop |
| Guild raid | Guild > Citadel (Dark Citadel rally) |
| Guild war | Wars / Front (`KingdomScreen.Wars`) |
| Campaign | Campaign (`GameFlow.Campaign`) |
| Heroes | Hero roster (`KingdomScreen.HeroRoster`) |
| Bag | Bag (`KingdomScreen.Collection`) |
| Military Academy | Progression > Research (Academy) |
| Calendar, 7-Day Festival | Events (`KingdomScreen.Events`) and the Festival |
| Flash / splash page | Loading screen (`splash-loading.jpg`) |
| Design boards (battle-and-results, city-actions, hero-progression, player-and-account, world-map-actions) | Battle and results, city building panels, hero upgrade, settings/account, map action menus |

Mockup icons are drawn as placeholders in code (`HudArt`). Final painted icons would replace them one for one.
