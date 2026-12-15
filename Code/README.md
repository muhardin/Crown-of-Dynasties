# Crown of Dynasties — Code

Milestone A (first playable on a phone) is implemented and tested on the local server and in the
Unity editor. Phone builds are not recorded yet. See [Milestone A status](#milestone-a-status).
Milestone B is in progress: packages 08 (three-ring Kingdom map), 09 (marches and gathering),
10 (Monster Hunt and Forge), 11 (Inventory), 15 (Recovery and reports), 17 (Battle Planner) and 19 (Timer breakdown) are built. See [Milestone B status](#milestone-b-status).

## Folder structure
```text
Code/
├── server/                          # Nakama 3.37.0 + Postgres 16.8, TypeScript runtime
│   ├── docker-compose.yml           # local only: enables COD_DEV_TOOLS (dev_grant RPC)
│   ├── src/
│   │   ├── heroes.ts                # 25 launch heroes
│   │   ├── catalog.ts               # gear, items, legacy siege stages
│   │   ├── ftue.ts                  # Milestone A: opening Siege, rebuild, first troops, practice,
│   │   │                            #   Campaign Chapter 1, guided objectives, request replay
│   │   ├── kingdom.ts               # Milestone B: three-ring map, tiles, marches, gathering,
│   │   │                            #   radar search, bookmarks
│   │   ├── hunt.ts                  # Milestone B: monsters, hunt results, wounds, Hospital, Forge, gear
│   │   ├── terrain.ts               # terrain of a map point and its Infantry/Ranged/Cavalry modifiers in fights
│   │   ├── battle_sim.ts            # server copy of BattleSimulation.cs: replays Dynasty Siege records
│   │   ├── inventory.ts             # Milestone B: item catalog, Bag starter kit, item use with replay
│   │   ├── recovery.ts              # Milestone B: troop status, Hospital beds, overflow queue, protection, mail, reports
│   │   ├── timers.ts                # Milestone B: one time calculation for every queue, saved breakdowns, shortcuts
│   │   ├── planner.ts               # Milestone B: march presets, hunt plans, hints, explanations, replays, intel flags
│   │   ├── planner_pvp.ts           # Package 17: castle-attack and Citadel-rally plans; explain and replay of an attack
│   │   ├── arena.ts                 # Package 35: 5v5 Hero Arena (teams, matchmaking, server-side fight, rating, rewards)
│   │   ├── anticheat.ts             # Package 37: rate limits, bot/RMT/top-up detectors, GM review, standing and appeals
│   │   ├── guild_shop.ts            # Package 47: Guild Credits (once per contribution, daily cap) and the Guild Shop
│   │   ├── banner.ts                # Package 33: Hero Banner (published odds, pity at 80, 14-day schedule)
│   │   ├── share.ts                 # Package 31: share cards with platform hand-offs, referral codes and rewards
│   │   ├── endgame.ts, kvk.ts       # prototype systems for later milestones
│   │   └── main.ts                  # kingdom state, storage (optimistic locking), RPC registration
│   ├── e2e_lib.mjs                  # shared HTTP helpers for the suites below; one suite at a time (a second one waits on lock port 17350; COD_TEST_LOCK=off skips it)
│   ├── test_milestone_a.mjs         # Milestone A acceptance suite (both nations in parallel)
│   ├── test_milestone_b.mjs         # Milestone B suite (map, two players racing for a tile, recall)
│   ├── test_milestone_b_hunt.mjs    # Package 10 suite (hunt, loot once, wounds, Forge, equip, heal)
│   ├── test_milestone_b_inventory.mjs # Package 11 suite (grant once, use, refusals, races, recall)
│   ├── test_milestone_b_recovery.mjs  # Package 15 suite (troop status, overflow order, mail, reports, retries)
│   ├── test_milestone_b_timers.mjs    # Package 19 suite (base vs reduced times, saved breakdowns, shortcuts)
│   ├── test_milestone_b_planner.mjs   # Package 17 suite (presets, prediction = fight, stale/private intel, replay)
│   ├── test_package_23_daily.mjs    # Package 23 suite (daily quests, chests, achievements, Treasury, events, Chapter 2)
│   ├── test_package_21_city.mjs     # Package 21 suite (18 buildings, Castle gates, builders, costs, Vault, Lv.25 cap)
│   ├── test_package_29_siege_modes.mjs # Packages 29+30 suite (Daily/Endless Siege, remote variants, rollback, Quick Play)
│   ├── test_package_49_gameplay.mjs   # Terrain in combat, trial Legendary siege, siege replay on the server, balance pass
│   ├── test_package_50_push.mjs       # Phone pushes: register, attack/scout, Guild rally and mail, quiet hours, summary
│   ├── test_package_51_webshop.mjs    # Web shop: Top-up ID lookup, checkout with the test payment, Add in the game
│   ├── test_package_52_map_events.mjs # Weather forecast, Gold Rush meteor, Wandering Merchant
│   ├── test_package_53_jungle.mjs     # Ambush Camps, day and night, castle banners
│   ├── test_package_54_front.mjs      # turn a march, Champion Duel, War Heat-Map
│   ├── test_package_55_spoils.mjs     # Gather Orders, Battlefield Gem Mines, Nemesis and Vengeance
│   ├── test_package_56_realm.mjs      # Outer Sanctums, King's Heritage Blessing, Royal Reward Chests
│   ├── test_package_57_rivalry.mjs    # Spirit of Resistance, Kingdom Relics, Hall of Fame, Kings' Council
│   ├── test_package_58_map.mjs        # Guild territory, timelapse, smoking castles, shield timers, King's statue, live battles
│   ├── test_package_59_wilds.mjs      # Kingdom Biomes, tribe warbands, tribe bidding, Behemoth Lairs and summons
│   ├── test_package_60_glory.mjs      # War Report Cards, Rally Break, Truce badges, Golden Trophy, Supreme and Grand Emperor
│   ├── test_package_61_clash.mjs      # KvK Clash of Realms: themed prep, War Buff, Unity Lock, Teleport, MVPs, brackets
│   ├── test_package_42b_world.mjs     # Package 42 second set (Royal Highways, Buff Shrines, Neutral Tribes)
│   ├── test_package_42_tactics.mjs    # Package 42 suite (weather, Weather Horn, outposts, world boss, Monster Lure, caravans)
│   ├── test_package_43_pve.mjs        # Package 43 suite (Guardian Beasts, Trial of Ages, relics, Royal Decrees, festivals)
│   ├── test_package_44_expansion.mjs  # Package 44 suite (Castle 30, T5, Awakening, capture/ransom, replays, comeback, Gazette)
│   ├── test_package_45_items.mjs      # Package 45 suite (signature items, web top-up, creator codes)
│   ├── test_package_45b_items.mjs     # Package 45 second item set (Hourglass, Signal Flare, Muster Notice, Chronicle Seal)
│   ├── test_package_45f_items.mjs     # Package 45 item 6 (Mentor Summon Token)
│   ├── test_package_45e_items.mjs     # Package 45 items 18/20/36 (Tactical Retrain, Wall Trap, Siege Practice)
│   ├── test_package_45d_items.mjs     # Package 45 items 5/10/31/39 (Revival Scroll, Soul Link Stone, Mercenary Contract, Heritage Dossier)
│   ├── test_package_45c_items.mjs     # Package 45 third item set (Royal Ceasefire Pact, Supply Drop Beacon)
│   ├── test_package_27_mobile.mjs     # Packages 27+38 suite (recovery codes on a new phone, notification settings, quiet hours)
│   ├── test_package_24_guild_progress.mjs # Package 24 suite (levels, ranks, emblem, gifts, Fest, Citadel unlocks, United Dynasty)
│   ├── test_package_25_chronicle.mjs  # Package 25 suite (Chronicle firsts, Throne War entries, Hall of Fame, leaderboards)
│   ├── test_package_26_economy.mjs    # Package 26 suite (shop, receipts, restore, refund and Gem debt, ledger, fair play)
│   ├── test_package_28_ops.mjs        # Package 28 suite (GM tools and audit, telemetry, support, live events)
│   ├── ops_drills.mjs                 # Package 28 drills (load, reconnect, Postgres backup and restore)
│   ├── test_package_35_37_17.mjs      # Packages 35, 37, 17 (Hero Arena, anti-cheat and fraud, PvP and rally planner)
│   ├── test_package_20_heroes.mjs     # Package 20 suite (roster, Tavern, shards, stars, level caps, lead/Governor passives, lore)
│   ├── test_package_22_progression.mjs # Package 22 suite (research branches, tiers T1-T4, specialists, Lord Talents, gear rarity, presets)
│   ├── config/siege_variants.json   # the built-in Daily Siege variants, ready to edit and publish
│   ├── test_e2e.mjs                 # prototype systems suite (32 RPCs)
│   ├── export_battle_fixtures.mjs   # saves server battle configs as Unity test fixtures
│   └── export_replay_fixtures.mjs   # golden siege replays (server sim) for the Unity cross-check test
├── web/                             # Web shop page for Gems top-up (Node, no packages): server.mjs, public/, providers/
└── client/                          # Unity 6000.6.12f1 project
    ├── Packages/manifest.json       # pinned: Nakama Unity SDK v3.23.0, uGUI 2.0.0, Test Framework 1.8.0
    ├── ProjectSettings/             # landscape only, com.pancaasia.crownofdynasties
    └── Assets/
        ├── Scenes/FirstPlayable.unity   # camera + GameFlow; all UI is built at runtime
        ├── Scripts/Core/                # BattleSimulation (deterministic), BattleConfig, CounterPractice
        ├── Scripts/Battle/BattleView.cs # battle rendering, hero placement, aimed Ultimates
        ├── Scripts/Game/GameFlow.cs     # first-playable screens, routed by the server objective
        ├── Scripts/Game/GameFlow.Campaign.cs # campaign map (stage select, stars, locks)
        ├── Scripts/Game/GameFlow.Welcome.cs  # welcome screen and nation banners
        ├── Scripts/Map/                 # Kingdom map: renderer (pan/zoom) and HUD/panels
        ├── Scripts/Nakama/              # client, saved sessions, retries with request ids, models
        ├── Editor/FirstPlayableSceneBuilder.cs
        └── Tests/{EditMode,PlayMode}/
```

## 1. Run the server

```bash
cd Code/server && npm install && npm run build && docker compose up -d
```

- API: `http://127.0.0.1:7350` (server key `defaultkey`), console: http://localhost:7351
- After changing `src/`, run `npm run build && docker restart cod_nakama`.
- `docker-compose.yml` sets `COD_DEV_TOOLS=true`, which enables the `dev_grant` test RPC.
  Never set it on staging or production.

## 2. Run the tests

Server (Nakama running):

```bash
cd Code/server && node test_milestone_a.mjs
```

```bash
cd Code/server && node test_milestone_b.mjs
```

```bash
cd Code/server && node test_milestone_b_hunt.mjs
```

```bash
cd Code/server && node test_milestone_b_inventory.mjs
```

```bash
cd Code/server && node test_milestone_b_recovery.mjs
```

```bash
cd Code/server && node test_milestone_b_timers.mjs
```

```bash
cd Code/server && node test_milestone_b_planner.mjs
```

```bash
cd Code/server && node test_milestone_c_guilds.mjs
```

```bash
cd Code/server && node test_milestone_c_citadel.mjs
```

```bash
cd Code/server && node test_milestone_c_pvp.mjs
```

```bash
cd Code/server && node test_milestone_c_board.mjs
```

```bash
cd Code/server && node test_milestone_c_throne.mjs
```

```bash
cd Code/server && node test_milestone_c_settler.mjs
```

```bash
cd Code/server && node test_milestone_c_moderation.mjs
```

```bash
cd Code/server && node test_package_23_daily.mjs
cd Code/server && node test_package_21_city.mjs
cd Code/server && node test_package_29_siege_modes.mjs
cd Code/server && node test_package_22_progression.mjs
cd Code/server && node test_package_20_heroes.mjs
cd Code/server && node test_package_27_mobile.mjs
cd Code/server && node test_package_24_guild_progress.mjs
cd Code/server && node test_package_25_chronicle.mjs
cd Code/server && node test_package_26_economy.mjs
cd Code/server && node test_package_28_ops.mjs
cd Code/server && node ops_drills.mjs
cd Code/server && node test_package_35_37_17.mjs
cd Code/server && node test_package_47_33_34_31.mjs
```

```bash
cd Code/server && node test_e2e.mjs
```

`test_milestone_c_throne.mjs` resets the shared Throne War with `dev_throne_schedule`; run it on its own,
not alongside the Unity PlayMode tests.

Unity (close the editor first; Nakama running for PlayMode):

```bash
/Applications/Unity/Hub/Editor/6000.6.12f1/Unity.app/Contents/MacOS/Unity -batchmode -nographics -projectPath Code/client -runTests -testPlatform EditMode -testResults editmode.xml
```

```bash
/Applications/Unity/Hub/Editor/6000.6.12f1/Unity.app/Contents/MacOS/Unity -batchmode -nographics -projectPath Code/client -runTests -testPlatform PlayMode -testResults playmode.xml
```

If you change battle numbers in `server/src/ftue.ts`, rebuild, restart Nakama and run
`node export_battle_fixtures.mjs` so the EditMode balance tests use the new configs, then
`node export_replay_fixtures.mjs` for the replay cross-check.

## 3. Play in the editor or on a phone

1. Open `Code/client` in Unity Hub (6000.6.12f1). Packages resolve from `Packages/manifest.json`.
2. Open `Assets/Scenes/FirstPlayable.unity` (or rebuild it with
   **Tools > Crown of Dynasties > Build First Playable Scene**) and press Play.
3. Phone: build a **Development Build** for Android or iOS (HTTP to the dev server is allowed
   for development builds only). Put the phone on the same Wi-Fi. On the "Cannot reach the server"
   screen, enter the computer's LAN IP and port 7350.

### Android development APK

Needs the Unity Android modules (Android Build Support, OpenJDK, SDK & NDK Tools):

```bash
~/.unity/bin/unity install-modules --editor-version 6000.6.12f1 -m android android-open-jdk-17.0.21.1+2 --cm
```

Build (close the editor first), about 7 minutes the first time and under a minute after that:

```bash
/Applications/Unity/Hub/Editor/6000.6.12f1/Unity.app/Contents/MacOS/Unity -batchmode -nographics -quit -projectPath Code/client -buildTarget Android -executeMethod CrownOfDynasties.EditorTools.AndroidBuild.BuildDevelopmentApk
```

Output: `Code/client/Builds/Android/CrownOfDynasties-dev.apk` (about 80 MB, arm64, Android 8.0+). Last built 2026-12-10 with Milestones A, B and C (packages 01–19).

Newest build: `CrownOfDynasties-phone-test-2026-12-13.apk` (104 MB), in the same folder. It was built from a copy of the
project with the server address set to `192.168.1.8`, so the phone must be on the same Wi-Fi as this Mac.
Development builds add `usesCleartextTraffic` (`Assets/Editor/AndroidDevCleartext.cs`); release
builds do not.

Install with USB debugging on:

```bash
adb install -r Code/client/Builds/Android/CrownOfDynasties-dev.apk
```

Or copy the APK to the phone and open it (allow "install unknown apps"). Start Nakama, then on the
"Cannot reach the server" screen enter the Mac's Wi-Fi IP (`ipconfig getifaddr en0`) and 7350.

## Milestone A status

What the first playable contains:

| Feature (plan.md) | Server | Client |
|---|---|---|
| 01 Opening | Objective path; Chapter 1 ends at "gathering" (next milestone) | Skippable 4-slide intro with pan/zoom and subtitles, nation choice (ID/MY), victory/defeat/retry screens |
| 02 Starter heroes | Pattimura line Ultimate, Parameswara area Ultimate + Attack buff; trial Legendary of the player's Nation fights beside them (`TRIAL_LEGENDARY_ENABLED`, half Attack, rebels +80% HP) | Aim preview follows the finger; release to cast |
| 03 Dynasty Siege | Session per attempt, result validation, 150 Timber + 100 Food once | One fortress, 2 defense points, 3 waves + Warlord, gate HP |
| 04 Castle rebuild | Ordered steps 50/25/25/50 Timber, exactly the reward | City screen with advisor (Raden Wijaya / Tun Perak) |
| 05 Troop training | First order: 100 Food, 10/10/10, 5 s, delivered on any load after it is due | Barracks countdown; counter practice with loaned squads |
| 06 Campaign Ch. 1 | Palapa Oath (ID), Defense of Melaka (MY); first clear 100 EXP + 50 Timber once; one Heritage Dossier | Dialogue, objectives, formation, EXP bar, replay, codex entry |
| 07 Account and save | Device sign-in, optimistic locking, request replay, timers continue while closed | Saved session, resume at the right screen, retries reuse the request id |

Not done yet:
- **Phone evidence**: no Android/iOS build has been made or recorded on a device.
- **Server re-simulation**: done for the Dynasty Siege (opening, Daily, Endless, Practice). The client
  sends its battle record (inputs and step count); `battle_sim.ts` replays it and the server's result
  wins. Campaign stages still use the range checks. Run EditMode `BattleReplayCrossCheckTests` on the
  Mac after any change to `BattleSimulation.cs` or `battle_sim.ts`, and re-export the golden replays
  with `node export_replay_fixtures.mjs`.
- **Art and audio**: units are coloured circles, and the intro has no voiceover. The intro uses the
  existing concept images.
- **Localization**: English only. ID strings are not extracted yet.

## Milestone B status

Packages 08, 09, 10, 11, 15, 17 and 19 from plan.md, with placeholder art (shapes and colours, not final art):

| Package | Server (`kingdom.ts`, `hunt.ts`, `inventory.ts`, `recovery.ts`, `timers.ts`, `planner.ts`) | Client (`Scripts/Map`) |
|---|---|---|
| 17 Battle Planner | Up to 4 named march presets per player. `battle_plan` takes a monster and a preset or troop mix, clamps it to the troops at home (flagging the rest with the reason: marching, wounded, healing or in the recovery queue) and predicts the fight with the same function dispatch uses, with a line-by-line explanation and hints (power gap, wounds above free Hospital beds, unworn gear). Scout intel is flagged fresh, stale (older than 10 minutes, or the monster changed since) or private (another player's report: nothing unless shared, and never their verdict). Every hunt now records the factors that decided it; `battle_explain` explains a past fight from them and `battle_replay` reruns it with another mix under the recorded hero level and gear, changing nothing | Plan button on the monster panel opens the planner: preset buttons, Save mix, ±5 per troop type, prediction, unavailable and intel flags, explanation, tips and Send hunt. Explain & replay on your combat reports, with a mix editor and the replay result |
| 19 Timer breakdown | Construction, training, research and Hospital healing take their time from one function: the base time (unchanged from before) minus listed reductions (Construction talent 3% per level; Barracks 5% per level above 1 for training; Castle 10% per level above 1 for research; Hospital level for healing; 75% cap). The breakdown is saved when a queue starts, so a later talent or building level never changes a running timer and a reconnect shows the same numbers. Speedups (now usable on any queue, with an optional `target`) and Guild Help are saved as shortcuts with the seconds they actually took off. `timer_breakdown` lists each queue as locked (with the reason), idle (with a preview of the next order) or running | Timers screen (map tools): each queue with its status, running timers with base, reductions, reduced time and shortcuts, a Speed up button per running queue, and a preview of the next order |
| 15 Recovery and reports | `troop_status` accounts for every troop (home, marching, training, wounded, healing, overflow); the Hospital holds 10 wounded per level; while beginner protection lasts, wounds beyond that join a starter recovery queue and come home free, one entry after another, otherwise they are lost; beginner protection lasts 72 hours and ends early at Castle level 6; a castle defeat grants 2 hours of post-defeat protection unless a longer protection is running (only `dev_castle_defeat` triggers it until PvP, package 14); mail kept with the kingdom (system and report mail; welcome letter with rewards once; claim and claim-all pay once and replay by requestId; mail with unclaimed rewards cannot be deleted); every march and scout files a report; a report is private until shared, and a shared report shows other players only the outcome, not troops, wounds, hero, loot or location; scouting a monster or resource tile costs 50 Food | Troops panel (also opened by tapping the march list): every group, Hospital beds, recovery queue with timers, protection, Heal; Mail with System, Reports and Guild tabs, unread counts on the Mail button, Claim, Claim all, View report; report screen with Share; Scout button on monsters; the portrait ring now shows any protection |
| 11 Inventory | One catalog: materials, Peace Shields (4h, 8h), Speedups, Resource Packs (Food, Timber, Stone), March Recall (behind `MARCH_RECALL_ENABLED`), and PvP items shown but refused until package 14; each item reports effect, source, whether it can be used now and why not; Bag starter kit (2 Food Packs, 2 Timber Packs, 1 March Recall) granted once on first open; `item_use` validates everything before changing anything, replays by requestId and loses write races safely, so an item is consumed once; shields refuse to stack while over 1 hour is left; speedups shorten training or healing; March Recall brings a march home at once and frees its tile | Bag grouped by category with Use and Use all, red reason text on items that cannot be used, a tap on them repeats the reason, March Recall march picker, active shield and speedup target, blue shield ring on the portrait; server refusals show the server's reason (client now unwraps Nakama's retry wrapper) |
| 08 Three-ring Kingdom | 600×600 map: Central Wonder, Imperial Ring, Guild Zones, Starter Lands; 8 chokepoint passes; generated Food/Timber tiles (Lv.1–2 outer, 3–4 middle, 5–6 imperial); new castles in the Starter Lands; viewport query; radar search; 20 bookmarks | Drag, pinch and scroll zoom; rings, walls, gates, roads, terrain; tiles with level badges; castles in nation colours with level and name tags; coordinates with copy and go-to; bookmarks; Kingdom overview (concept painting) |
| 10 Monster Hunt and Forge | Monsters on free map cells (Lv.1–2 in the Starter Lands, mostly Lv.1, up to Lv.6 in the Imperial Ring); a hunt is a march: same slots, reservation (one hunter per monster) and recall; the fight is decided from troops, hero level and gear and shown in the preview; on return, loot and wounds are applied once; the first victory guarantees a Forge Token; Bronze Bracer recipe (1 Forge Token, 5 Bronze Scraps, 300 Gold, +5% march attack); equip/unequip on a hero; Hospital heals wounded troops for Food over time | Monster markers with power; monster radar; hunt panel with predicted victory, wounds and loot; Bag with items, Forge, gear and Hospital; bracer badge on the portrait; Heroes panel lists worn gear; tapping the objective opens what it asks for |
| 09 Marches and gathering | Preview (route through passes, travel, gather, load); dispatch reserves the tile and troops (first dispatch wins, safe under simultaneous requests); recall while marching or gathering; load credited once on return; depletion and 30-minute regrowth; 2 march slots | Troop picker with live preview; dashed march lines with moving tokens (yours green, others red); march list with timers and Recall; return toast |

Map opens after Campaign Chapter 1 (objective step 9). Then: first gather (9), first hunt victory
(10), forge the Bronze Bracer (11), equip it (12). New RPCs: `armory`, `forge_craft`, `gear_equip`,
`gear_unequip`, `hospital_heal`, `inventory`, `item_use`, `troop_status`, `mail_list`, `mail_read`,
`mail_claim`, `mail_delete`, `guild_mail_send` (refuses until Guilds exist), `report_list`, `report_view`,
`report_share`, `scout_tile`; `map_search` takes `kind: "monster"` and `maxLevel`; `dev_grant` (dev only)
also takes `items`; `dev_castle_defeat` (dev only) stands in for a lost defense until PvP;
`timer_breakdown`; `item_use` takes `target` for speedups; `dev_advance_marches` also fast-forwards the
construction, training and research queues.

Not done in 19: Guild Help works between any two players until Guilds exist (package 12); base times are
still the short prototype values, so small reductions can round to the same second.

`preset_list`, `preset_save`, `preset_delete`, `battle_plan`, `battle_explain`, `battle_replay`. Not done in 17:
monsters have no troop-type weakness, so hints are about total power; player-vs-player plans wait for
packages 13 and 14; hunts fought before this change have no recorded factors and cannot be explained.

Not done in 15: Guild mail (needs Guilds, package 12); scout and combat reports against other players
(need PvP, package 14). The older `get_mail_inbox` RPC (KvK prototype) still reads its own separate inbox.
`dev_advance_marches` (local dev server only) fast-forwards marches for tests.

Not done in 08/09: Guild pins (need Guilds, package 12), sharing a coordinate as a chat link
(chat comes with Guilds), live push updates (the map refreshes every 5 seconds), final map and
monster art. Package 10 keeps the Hospital minimal (one healing job, no capacity limit); package 15
adds the full Hospital, troop status screen and mail reports.

Since Milestone C: Guild Help is Guild-only, Guild mail and Guild pins exist (package 12), Anti-Scout and
Guardian's Seal work (package 14), PvP scout and battle reports exist (package 14), and dev_castle_defeat is
only a test shortcut now that real castle battles exist.

## Milestone C status

Packages 12, 13, 14, 16 and 18 from plan.md, built in the editor with placeholder art. None has been
checked on a phone yet. Editor evidence (screenshots 33–55, EditMode and PlayMode results, server logs):
[Evidence/milestone-c-editor](../Evidence/milestone-c-editor).

| Package | Server | Client |
|---|---|---|
| 12 Guilds | `guilds.ts`. One Guild document (collection `guilds`) is the source of truth; every change is one versioned write together with the kingdoms it touches. Create (500 Gold, unique name and tag), open or approval joining, leave (the last member disbands), kick, Leader/Officer/Member permissions, transfer leadership. Chat: 100 messages kept, 200 characters, 1-second cooldown, blocked-word filter, map-spot links, report (3 reports hide a message), hide and mute by Officers. Guild Help: one request per running timer, up to 10 helps, each cuts max(5 s, 5% of the time left), shown as a shortcut in the timer breakdown. Donations to a treasury, 5 map pins, Guild mail, activity log | Guild screen (bottom bar): directory with search and founding form; Chat, Board, Members, Help, Citadel and Info tabs; Help all; Go to on links and pins |
| 13 Dark Citadel | `citadel.ts`. Four Citadels in the Guild Zones (Lv.1–3). The Leader or an Officer opens a rally with a 1, 5 or 15-minute wait; members join with troops, which leave the castle and take a march slot. At departure a rally with fewer than 2 members is cancelled and every troop returns; otherwise the fight is decided once and the rally marches, returns, sends wounded to each owner's Hospital and mails each member their share (Gold, Food, Bronze Scraps, a speedup) plus Treasury Gold. A rally is settled whenever a member opens the Guild or Citadel screens | Citadel tab: Citadel list, wait choice, open, join with all troops, withdraw, cancel, live rally with members, power and result, recent rallies; the march counter shows the rally's slot |
| 14 PvP scouting and defense | `pvp.ts`. Scout (100 Food), attack and reinforce other castles. Every march toward a castle is written to that castle's inbound list; due arrivals resolve in arrival order (same second: dispatch order) in one write of the castle, every sender and every reinforcing owner. Peace Shield, beginner and post-defeat protection are checked on arrival, so a shield raised mid-march turns an attack back with no losses. Attacking ends your own beginner protection and shield only after you confirm. Repeat-attack protection: 2 attacks an hour on one castle. Watchtower decides what scouts learn (Lv.1 resources and rounded troops, Lv.2 troops by type and Wall, Lv.3 reinforcements and hero) and what you see of incoming marches; Anti-Scout hides everything. Embassy holds 100 reinforcement troops per level, only from your Guild; they stay their owner's (wounds go to the owner's Hospital) and only the owner recalls them. Wall adds 5% defense per level above 1; a win takes up to 10% of resources and triggers post-defeat protection and an armed Guardian's Seal | Tap a rival castle: info, troop picker, Scout, Attack (with the protection confirmation), Bookmark; a guildmate's castle offers Reinforce. Defense panel (your castle → Defense): protection, Watchtower, Embassy, incoming marches, your PvP marches with Recall or Call home, PvP reports |
| 18 Guild Operations Board | `board.ts`. Rules (Leader), up to 5 notices (Leader and Officers), up to 6 open operations: a pinned Dark Citadel rally or a defense or gathering call with a start time and an optional Food supply goal. RSVP going, maybe or no; supplies capped at the goal go to the Treasury. A pinned rally's status follows the rally itself, so a rally cancelled or finished elsewhere shows the same on every member's board after reconnect, and cancelling a pinned rally from the board cancels the rally and returns everyone's troops | Board tab: rules, notices with Remove, operations with Going/Maybe/No, Send 100 Food, Go to, Cancel, a Pin button for the gathering rally, and one input that posts a notice, a defense call or the rules depending on your role |
| 16 First Throne War | `throne.ts`. One war document (collection `events`). Event Hub with the schedule in Unix time (shown in local time), registration by Leader or Officer for two Guilds, marching on the Central Wonder during the battle window, live scores (1 point a second to the holding Guild), garrison battles in arrival order, withdraw, a closing rule (arrivals at or after the close turn home without fighting), ties going to the Guild holding the Wonder at the close (a draw if it is empty), every garrison troop sent home at the close, rewards claimed once per player (victor: Throne Holder title, banner, 2,000 Gold; contender: title, banner, 500 Gold) and the Wonder's national form (Indonesia: Candi Agung; Malaysia: Istana Mahkota) in `map_view` | Events (map tools): schedule in local time, Guilds with scores and holder, your garrison and incoming marches, Register, March all, Withdraw, Claim rewards, result and war log; the Wonder on the map is recoloured and renamed for the winner's nation |

New RPCs: `guild_create`, `guild_list`, `guild_view`, `guild_join`, `guild_decide`, `guild_leave`, `guild_kick`,
`guild_set_role`, `guild_edit`, `guild_chat_send`, `guild_chat_report`, `guild_chat_hide`, `guild_mute`,
`guild_help_request`, `guild_help_all`, `guild_donate`, `guild_pin_add`, `guild_pin_remove`, `citadel_view`,
`rally_start`, `rally_join`, `rally_leave`, `rally_cancel`, `pvp_status`, `castle_view`, `pvp_dispatch`,
`pvp_recall`, `guild_rules_set`, `guild_notice_post`, `guild_notice_remove`, `guild_op_pin`, `guild_op_rsvp`,
`guild_op_contribute`, `guild_op_cancel`, `event_hub`, `throne_register`, `throne_march`, `throne_withdraw`,
`throne_claim`. Dev only: `dev_guild_bot` (join, chat, help_all, report, rally_join, rival, attack,
throne_rival, throne_march), `dev_guild_advance`, `dev_set_building`, `dev_pvp_arrive`,
`dev_throne_schedule`, `dev_throne_advance`, `dev_throne_set`.

### Finishing pass (2026-12-10)

| Item | What changed |
|---|---|
| Watchtower and Embassy upgrades | City → Palace/Defense: Defense panel has Embassy and Watchtower buttons that open the normal upgrade panel, which says what the next level gives (Embassy +100 reinforcement troops; Watchtower Lv.2 and Lv.3 intel) |
| Map markers | `map_view` returns `overlays` (Guild pins, the four Dark Citadels with your Guild's rally status) and the Wonder's war status (holder tag, garrison), and adds PvP lines to `marches`: your scouts, attacks, reinforcements and Wonder marches, and marches heading to your castle (sender named from Watchtower Lv.2, counts from Lv.3). The map draws pins as gold flags, Citadels as purple keeps, reinforcements in gold, and labels lines Scouting, Attacking, Reinforcing, To the Wonder or Stationed |
| Background settlement | `settler.ts`: a server match started with the module sweeps every 3 seconds and settles due castle arrivals, Dark Citadel rally departures and returns, Throne War arrivals and the war's close (score is banked at most every 30 seconds). It uses the same settle functions and versioned writes as the RPCs, so a player request that gets there first wins and nothing settles twice. `dev_settle_now` runs one sweep for tests |
| EN / ID text | `UI/Loc.cs`: the English text is the key, UIKit translates every label it creates or relabels, multi-line labels translate line by line, and a missing entry shows English. Indonesian covers the HUD, City buildings, troops and the Guild, Board, PvP and Event Hub screens. Kingdom (map tools) → Language switches every open label at once and is saved on the device. Server text (reports, errors, mail) is still English. The Indonesian table is a first draft that needs a native speaker's review |
| Moderation | `moderation.ts`: `mod_reports` lists reported Guild chat messages grouped per message (reports, reasons, hidden, author mute); `mod_resolve` hides, restores (clears reports) or dismisses, optionally muting the author for 1 or 24 hours, mails the author, closes the reports and writes `moderation_log`. Moderators are the user ids in the `COD_MODERATORS` runtime env value (comma separated); in local development `dev_make_moderator` flags the caller. Moderators see a Moderation button on the Kingdom overview |
| City HUD restyle | `UI/HudArt.cs` draws gold-rimmed frames, navy and crimson buttons, round buttons and placeholder icons in code. Resource bar with icons, icon bottom bar (Campaign in crimson), city building badges (hammer + progress bar while upgrading, swords while training, green check when ready, red cross for wounded), round WORLD and SEARCH buttons and a Guild Chat line in the city. The server now records `upgradeStartAt` and the training `startAt` for the progress bars. The city painting is still `melaka-city-interior.png`; a clean painting matching the new mockup (no UI baked in) is needed to finish the look |
| Siege gameplay pass | Dynasty Siege now has three winding roads the enemies follow (`paths` in the battle config), two Gate Guards that block and fight back, four stone platforms where the hero stands or the player builds an **Archer Tower** or **Bronze Cannon** with battle gold (start 120, +2/s, gold per kill) and upgrades them to level 3, distinct enemy looks (spearman, fast raider, shield escort, Warlord), a 1x/2x speed toggle and a 1–3 star result (3 = gate above 70% and both guards alive). Every hit is animated from the simulation's `Hits` events: hero bolts, arrows, cannonballs with splash, guard strikes, damage numbers and death puffs. The cinematic story dialogue (`UI/DialogueView.cs`) has a portrait medallion, name tag, typed text and Skip. Balance (25 seeds per bot): Ultimates only win every time with mostly 2 stars; towers plus Ultimates earn 3 stars; idling loses. Campaign battles are unchanged |

New RPCs: `mod_reports`, `mod_resolve`. Dev only: `dev_settle_now`, `dev_make_moderator`.
New server suites: `test_milestone_c_settler.mjs`, `test_milestone_c_moderation.mjs`.

Not done in Milestone C:
- Not checked on a phone; no soft launch.
- Indonesian is a first draft. Since 2026-12-13 it also covers server messages (`UI/LocServer.cs`).
- The Throne War schedule is one global document; `dev_throne_schedule` starts a new one. The default
  (created on first view) opens registration at once and starts the battle the next day at 12:00 UTC.
- Battle Planner hints still cover monster hunts only; PvP and Citadel fights use the same power formula
  but have no planner view yet.

## Public v1.0 status

### Package 23: Campaign and daily play (2026-12-10)

| Item | What changed |
|---|---|
| Daily quests | `daily.ts`: a check-in quest plus four quests a day picked per player from a pool (build, train, march, gather, hunt, win a battle, heal, and Guild help/donate for Guild members). Progress comes from the actions themselves through `trackQuest()` hooks in the existing RPCs. Each quest pays resources or items and 20 activity points; chests open at 20, 60 and 100 points. The day resets at 00:00 Western Indonesia Time (UTC+7). |
| Event calendar | A themed event every day of the week (Harvest Festival, Training Drills, Builders' Guild, Hunter's Moon, Guild Unity Day, Siege Day, Grand Market). The matching daily quest pays double and the event has its own bonus task. The Quests panel's Events tab shows today's event and the coming week. |
| Achievements | Nine achievements with three tiers each (Castle level, building, training, gathering, monsters, battles, Guild help, forging, daily quests), counted from lifetime stats. Each tier pays Gems and speedups once. |
| Royal Treasury | Collects Food, Timber and Gold per hour from the Castle level while you are away, up to 8 hours (50% faster on Grand Market day). Players back after an hour see a "Welcome back" popup with a Collect button. |
| Campaign Chapter 2 | `chapters.ts`: three stages per starter nation (Indonesia: Landing on the Clove Isles, The Clove Groves, The Rebel Lord's Fort; Malaysia: Night Raid on the Godowns, The Hill Watch, The Pirate King's Fleet), played with roads, towers and battle gold. Stages unlock in order; first clears pay hero EXP, Timber, Food and Gold; replays pay 300 Timber; best stars are kept. The stories are original fiction. Balance (25 seeds per bot): idling loses every stage, towers plus Ultimates always win with 3 stars, Ultimates alone still win but the finales need towers for good stars. |
| Campaign map | `GameFlow.Campaign.cs`: once Chapter 1 is cleared, Campaign opens a painted map with the stages on a road, best stars, locks and the next stage glowing. A detail panel shows the story, rewards and a Battle button. The result screen offers Next stage. |
| Hero lore | The Heroes panel shows the full-body art, gear, quote and three lore chapters: the first is open, the second opens after Campaign Chapter 1 and the third after Chapter 2. |
| Kingdom HUD | A Quests tile (scroll icon) leads the right-side menu, with a red badge counting rewards waiting. The daily state refreshes every minute. |

New RPCs: `daily_view`, `daily_claim`, `daily_chest`, `achievement_claim`, `treasury_claim`, `campaign_list`. `campaign_start` now takes a `stageId`. Dev only: `dev_daily`.
New server suite: `test_package_23_daily.mjs`. New Unity tests: `ChapterTwoStagesAreWinnableWithTowers` (EditMode) and `DailyPlay_QuestsCampaignLore` (PlayMode).

Not done yet in package 23:
- Not checked on a phone. The Unity tests have not been run yet.
- Offline rewards are the Treasury only; there are no AFK hero rewards.
- The event calendar is a fixed weekly table in code; remote configuration comes with package 32.
- The new screens' text is English only (no Indonesian entries yet).
- Only Chapters 1 and 2 exist; China, Japan and Germany chapters wait for those nations.

### Package 21: City progression (2026-12-10)

| Part | What was built |
|---|---|
| Buildings | `city.ts`: 18 buildings up to Lv.25. Castle, Wall & Gate, Watchtower, Farm, Lumber Mill, Barracks, Hospital and Embassy are open from the start; Quarry (Castle Lv.3), Vault (4), Academy (5), Ore Mine and Forge (6), Tavern (7), Market (8), Siege Workshop (9), War Pavilion (10) and Kingdom Monument (15) unlock with the Castle. A building cannot rise above the Castle; the Castle needs the Wall at its own level. |
| Costs and queue | Food and Timber at every level (500 and 400 × level up to Lv.4, then growing 18% a level), Stone from Lv.5 and Gold from Lv.10. Two builders: a third construction waits. Build time is unchanged (10 s × level, then the timer reductions). |
| Durable completion | A construction whose time is up completes when the city loads (`get_city`, `get_kingdom`), so nothing is lost if the app was closed. `complete_building` still works and answers once for work the server already finished. |
| Effects | Live: production (Farm, Lumber Mill, Quarry, Ore Mine), Wall defense, Watchtower intel, Hospital beds and healing, Barracks training speed, Embassy capacity, Academy research speed (2% a level, in the timer breakdown) and Vault protection (5,000 × level of Food, Timber and Gold kept out of castle raids). Forge, Tavern, Market, Siege Workshop, War Pavilion and Monument say which later package opens their system instead of showing a bonus. |
| Client | `KingdomScreen.CityProgress.cs`: the Construct panel lists all 18 buildings as cards (level, status, lock), and each building opens an upgrade panel with the level jump, effect now and next, requirement, cost (short amounts in red), time and builders, in the city-actions mockup style. |

New server suite: `test_package_21_city.mjs`. `test_e2e.mjs` and the `City_HudBadges` PlayMode test now raise the Castle to Lv.2 (dev tool) before upgrading the Farm, because of the Castle rule.

Not done yet in package 21:
- Not checked on a phone. The Unity tests have not been run yet.
- Only the original eight buildings have spots on the painted city map; the others open from Construct.
- Construction does not cost Ore; Ore is for later gear and troop-tier work.

### Packages 29 + 30: Dynasty Siege modes and Quick Play (2026-12-10)

| Part | What was built |
|---|---|
| Daily Siege | `siege_modes.ts`: one variant a day for every player, rotating through the live list. Rounds are free, 3-5 waves with one boss, the last wave by 45 s, and a time limit of at most 120 s. The first win of the day pays the variant's reward once; later wins are free practice. Open as soon as the opening siege is won. |
| Variants as data | Each variant sets its waves, enemies, towers on/off, gold, gate HP, Gate Guards, an optional fixed hero level, enemy HP scale, win condition and reward. Seven ship built in (Raider Rush, Hero Alone, Shield Wall, Last Gate, Harbor Landing, Equal Footing, Warlord Hunt); `server/config/siege_variants.json` holds the same list. |
| Remote config | `siege_config_publish` checks every variant and refuses the whole list if anything is wrong, so nothing half-broken goes live. A good list is live for the next battle with no app update; `siege_config_rollback` restores the previous list; `siege_config_view` shows the live version and per-variant starts, wins and losses. These are ops calls, enabled on dev servers only until the GM console has roles. |
| Endless Siege | 25 waves that grow stronger, with a Warlord every fifth. The score is waves cleared, checked against the time played, and it keeps a personal best and a Nakama leaderboard (`endless_siege`). |
| Quick Play (30) | `quick_play` picks one thing to do now that needs no timer. During the guided opening it is the story objective. After that, in order: today's Daily Siege, rewards waiting in Quests, a free builder with an affordable upgrade, or an Endless run. |
| Client | A gold **Quick Play** button and a **Sieges** button on the Kingdom HUD under the map tools. `GameFlow.SiegeModes.cs`: the Sieges screen (Daily card with rules, reward, tomorrow's variant and reset time; Endless card with best, rank and top 5), Daily and Endless battles with a **Sieges** exit button, and result screens. |

New RPCs: `siege_modes`, `daily_siege_start`, `daily_siege_finish`, `endless_siege_start`, `endless_siege_finish`, `quick_play`, `siege_config_view`, `siege_config_publish`, `siege_config_rollback`. Dev only: `dev_siege_config_reset`, `dev_siege_new_day`.
New server suite: `test_package_29_siege_modes.mjs`. New PlayMode test: `SiegeModes_QuickPlayDailyEndless`.

To publish a new week's variants on a dev server, send the edited `config/siege_variants.json` to `siege_config_publish` (body `{"variants":[...], "note":"week 2"}`).

Not done yet in packages 29 + 30:
- Not checked on a phone. The Unity tests have not been run yet.
- Ad-creative capture (vertical 9:16 recording of a run) is not built.
- Analytics are server counters and log lines only; there is no dashboard yet.
- The quick arena match named in package 30 needs package 7's 5v5 Arena.
- The new screens' text is English only.

### Package 22: Research and combat progression (2026-12-10)

| Part | What was built |
|---|---|
| Research | `progression.ts`: 15 nodes in four branches — Economy (Irrigation, Masonry, Scholarship, Stonecutting), Military (Drill Yard, Shield Craft, Infantry/Ranged/Cavalry Tiers), Monster Hunt (Beast Slayer, Keen Eye, Field Medicine) and Siege & Wonder (Imperial Siegecraft, Fortification, Siege Engineering). The first node of each branch is open from the start; the rest need Academy levels and earlier nodes. Cost is Gold (and Food deeper in), time grows with level, one research runs at a time and it finishes on its own. The old ids and `start_research` / `complete_research` still work. |
| Troop tiers | Tier research opens T2, T3 and T4 per type (Academy Lv.1/5/10 and Drill Yard Lv.2/4/6). A type fights at its highest open tier: power x1.4 / x1.9 / x2.5; training costs x1.6 / x2.4 / x3.4 and takes up to twice as long. Simplification: the whole garrison of that type is retrained when a tier opens; there are no mixed-tier armies. |
| Specialists | Siege Engineers (Siege Workshop, 50 per level): +1% power in castle attacks per 10, up to 30%, raised by Siege Engineering. Tacticians (War Pavilion): +1% troop power per 20 (up to 10%) and +1% construction and research speed per 40 (up to 10%). Own training queue. |
| Where bonuses apply | Troop power in hunts, PvP, rallies and Throne War (`powerWith`); castle defense (Shield Craft, Bulwark, Fortification on the Wall); hunt loot and wounds; Food/Timber/Stone/Ore production; and the timer breakdown (Masonry, Scholarship, talents, gear, Tacticians). The Battle Planner explains each bonus. Hunt reports saved before this package replay unchanged. |
| Lord Talents | Seven talents in War, Economy and Hunt trees, each to Lv.5; second-row talents need the first. Points: 5, plus 1 per Castle level above 1, plus 1 per 5 research levels. `talent_reset` returns every point for 1,000 Gold. |
| Gear | Grades Common → Uncommon → Rare → Epic → Legendary → Mythic (x1, 1.5, 2, 3, 4.5, 6). `gear_combine` turns four identical unequipped items into the next grade for Bronze Scrap and Gold; higher grades need Forge levels. New ring gear at Forge Lv.1: War Seal (attack), Architect's Signet (construction) and Scholar's Signet (research). Presets: save War, Builder and Research sets from the lead hero and swap the whole set in one tap. |
| Client | A **Research** button on the Kingdom HUD opens the Progression panel (`KingdomScreen.Progression.cs`) with Research (four branch tabs), Lord Talents, Troops (tiers and specialist training) and Gear (grades, combine, presets) tabs. The Academy, Forge, Siege Workshop and War Pavilion now describe what they do. |

New RPCs: `progression_view`, `research_start`, `talent_upgrade`, `talent_reset`, `specialist_train`, `gear_combine`, `gear_preset_save`, `gear_preset_apply`. Dev only: `dev_progression`.
New server suite: `test_package_22_progression.mjs`. New PlayMode test: `Progression_ResearchTalentsTroopsGear`.

Not done yet in package 22:
- Not checked on a phone. The Unity tests have not been run yet.
- Numbers (costs, times, bonuses) are first-pass and not balanced against real play.
- Gear is still equipped from the Bag; the Gear tab combines and swaps presets only.
- Research and tier icons use the existing icon set; there is no tree graphic yet.
- The new screens' text is English only.

### Package 20: Nations and heroes (2026-12-10)

| Part | What was built |
|---|---|
| Roster | The 25 Launch Heroes, five per nation (Indonesia, Malaysia, China, Japan, Germany): 18 earnable (5 starters, 10 campaign, 3 Guild) and 7 proposed premium. Every hero has stats, an ultimate, a passive, a quote and three lore chapters. `hero_roster` returns the whole roster with what each hero needs next. |
| Acquisition | No random draws. 10 shards recruit a hero. Starters of other nations: Gold in the Tavern (2,000 a shard, 10 a day). Campaign heroes: 5 shards per Chapter 2+ first clear and 1 per replay win (10 a day), sent to the campaign hero the player picks. Guild heroes: Guild Merit (1 per 1,000 donated to your Guild, 5 Merit a shard). Any earnable hero: one free Tavern pick of 2 shards a day. The Tavern (Castle Lv.7) hosts the exchanges. |
| Premium heroes | Listed with their full details and "Not on sale". `offers` is empty: no paid offer is active until the economy package (26) passes its fair-play review. |
| Stars and levels | Stars 1-5 from shards (10, 20, 40, 80). The level cap is 20 at 1 star, +10 a star (60 at 5). Levels cost 200 Gold x level; campaign EXP also stops at the cap. Hero Might (base power x level x stars) is added to the kingdom's Might on recruit, level and star. |
| Passives | Each hero has one passive that grows with stars (x1 to x2). Army passives (troop-type attack or toughness, rally) work while the hero leads marches: hunts, PvP, rallies and Throne War. City passives (construction, research, gathering, Gold, healing, garrison defense) work while the hero is Governor. `hero_assign` sets the lead hero and the Governor. The Battle Planner and the timer breakdown name the hero. Simplification: "rally capacity" counts as rally power until rally sizes exist (Guild progression). |
| Lore | Chapter 1 is always open, chapter 2 opens at Lv.5, chapter 3 at 3 stars. |
| Client | The Heroes collection's detail now has **Manage** (owned) or **How to get** (not owned), opening the hero's page (`KingdomScreen.HeroRoster.cs`): skills and which slot the passive works in, how to get them and shard progress, Recruit / Add a star / Level up, Lead marches / Make Governor, the Tavern buttons and the lore chapters. Shards and Guild Merit show in the Bag. |

New RPCs: `hero_roster`, `hero_recruit`, `hero_star_up`, `hero_level_up`, `hero_assign`, `tavern_exchange`, `hero_campaign_target`. Dev only: `dev_hero`.
New server suite: `test_package_20_heroes.mjs`. New PlayMode test: `Heroes_RosterPageAndTavern`.
Changed old tests: the Battle Planner suite and the package 22 suite now expect the starting hero's Infantry passive in their power numbers; the package 29 leaderboard check allows for earlier test runs on the shared board.

Not done yet in package 20:
- Not checked on a phone. The Unity tests have not been run yet.
- Original art: only Pattimura and Parameswara have full portraits; the other 23 heroes have none. Cultural audio is not made. Both need artists and composers.
- Campaign chapters exist for Indonesia and Malaysia only, so campaign shards for other nations' heroes come only from choosing them as the target.
- Guild Merit from donations is not covered by the new suite (it uses the dev Merit grant).
- Numbers are first-pass and not balanced against real play. The new screens' text is English only.

### Packages 27 + 38: Mobile experience and low-end performance (2026-12-10)

| Part | What was built |
|---|---|
| 30 FPS preset and texture tiers (27, 38) | `UI/PerformanceSettings.cs`: **Auto**, **Battery saver (30 FPS)** and **Smooth (60 FPS)**, saved on the phone and applied at start-up. Battery saver also halves texture resolution (the low-RAM texture tier), turns off anti-aliasing and shadows. Auto picks Battery saver on phones with 3 GB of RAM or less. `FpsProbe` measures the real frame rate, shown in Settings for QA. |
| Install budget (38) | `Editor/AndroidBuild.cs` now checks every build against the 1 GB initial-install budget, writes `Builds/Android/size-report.txt` with the size and the ten largest assets, and fails a batch build that goes over. |
| Account recovery (27) | `device_settings.ts`: `recovery_code_create` shows a 16-character code once (e.g. `ABCD-EFGH-JKLM-NPQR`, no look-alike characters) and links it to the account as a Nakama custom ID; the game never stores the code. On a new phone, Settings → Account → **Recover** signs in with the code (never creating an account), links that phone and keeps the session, so later launches open the same kingdom. A new code retires the old one; `recovery_code_revoke` removes it. |
| Notifications and quiet hours (27) | `notify_get` / `notify_set`: all on/off, six types (construction, research, training, attacks, guild, events), quiet hours in local time (default 22:00-07:00) and whether attacks may wake the player. The phone's time zone is sent with every change. `notify_get` also returns the coming notices from running timers, each moved to the end of quiet hours when it would land inside them. |
| Settings screen | `Game/GameFlow.Settings.cs`, opened from the welcome menu and the Kingdom overview: Graphics, Notifications, Account, and Language & Audio tabs. |

New RPCs: `notify_get`, `notify_set`, `recovery_status`, `recovery_code_create`, `recovery_code_revoke`.
New server suite: `test_package_27_mobile.mjs`. New PlayMode test: `Settings_PerformanceNotificationsRecovery`.

Not done yet in packages 27 + 38 (most of these packages is device and build work):
- No iOS build exists, and nothing has been run on a phone: the 30 FPS preset, readable UI and quiet hours are untested on devices, and there is no chosen low-spec test device yet.
- Phone notifications (2026-12-13): `Game/PhoneNotices.cs` hands the plan to Android with Unity Mobile Notifications 2.5.0, so it works with the game closed or offline. The server makes the plan (`phoneNotices` in `device_settings.ts`: buildings, research, training, healing, marches home, protection ending in 30 minutes; types, quiet hours and time zone applied; several notices held for one morning become one) and sends it in every kingdom answer as `kingdom.phone`. `Editor/NoticeSetup.cs` sets the icon and keeps notices after a phone restart. Exact alarms are off, so Android may show a notice some minutes late. Pushes for attacks, Guild and event messages are added on 2026-12-14 (see below). Nobody has seen a notice on a real phone yet.
- Download-on-demand (Addressables, asset updates and fallback) is not built: the Addressables package is not installed and there is no content server. All art still ships in `Resources` (about 59 MB).
- Locales: English and a first-draft Indonesian only. Malay, Chinese, Japanese and German come after the soft launch, as the plan says. There are no subtitles yet (the intro has no spoken lines to subtitle).
- "Readable map and combat feedback" got no specific change in this pass beyond the earlier UI style work.


### Packages 24, 25, 26 and 28: Guilds, Chronicle, Shop and Operations (2026-12-11)

| Package | What was built |
|---|---|
| 24 Guild progression | `guild_progress.ts`: Guild levels 1–10 (XP from Help, donations and Citadel wins); ranks R1–R3 under the Leader (R5) and Officers (R4), where R2 may pin places and R3 may also open Citadel rallies; an emblem editor (shape, colour, symbol; some symbols unlock with level); Guild Gifts for every member after a Citadel win; a weekly Guild Fest with three tiers; Citadel levels 4 and 5 (Shattered Bastion, Obsidian Throne Fort) that open after clearing the level below; rallies take 9 + Guild level + War Pavilion level / 5 members. United Dynasty gives +10% rally power with 3+ nations' signature units; it is off until three nations are playable (remote_config `united_dynasty` overrides the list). Client: the Guild **Progress** tab, and locked Citadels in the Citadel tab. |
| 25 Kingdom objectives | `chronicle.ts`: the Kingdom Chronicle (first Guild, first Citadel clears, first Castle 10/15/20/25, every Throne War) and the Throne War Hall of Fame; Nakama leaderboards for Might, Castle level and Guild level, written only when a value changes. Client: the **Kingdom Monument** in the city (Chronicle and Rankings) and a Rankings button in the Event Hub. Outer Sanctums, royal titles and blessings are deliberately deferred until the first Throne War format is reviewed. |
| 26 Economy and shop | `economy.ts`: cosmetics (castle and hero skins, march trails, banners) for Gems or store purchase; receipts are validated on the server (Google and Apple through Nakama; signed test receipts only when `COD_DEV_TOOLS=true`); restore, equip, refunds that take back Gems or leave a Gem debt, and a fraud log for a receipt reused on another account; a Gem ledger that reconciles start + logged = balance; a fair-play report. Battle Pass, VIP, hero packs and Gem convenience items stay closed until a GM approves the economy review (`gm_economy_review`). Client: the **Shop** (Cosmetics, Gems, My cosmetics, Coming later). |
| 28 Operations | `ops.ts`: GM tools for moderators, each written to an audit log (lookup by id or castle name, battle and economy logs, grants with a written reason sent as mail, refunds, economy review, support replies, live-event publish and rollback, health); client crash/error telemetry grouped by message and a frame-rate sample every 5 minutes; support tickets (Settings → **Support**); live events scheduled from the server (Event Hub → **Events**). `ops_drills.mjs` runs a load drill (`COD_LOAD_PLAYERS`, default 60), a reconnect drill and a Postgres backup-and-restore drill. |

New RPCs: `guild_progress`, `guild_set_rank`, `guild_emblem_set`, `guild_gift_claim`, `guild_fest_claim`, `chronicle_view`, `leaderboards`, `shop_view`, `shop_buy`, `shop_purchase`, `shop_restore`, `cosmetic_equip`, `economy_view`, `fair_play_report`, `telemetry_report`, `support_ticket_create`, `support_tickets`, `live_events`, `live_event_claim`, the `gm_*` tools and `ops_health`; dev only: `dev_guild_progress`, `dev_chronicle`, `dev_test_receipt`.
New server suites: `test_package_24_guild_progress.mjs`, `test_package_25_chronicle.mjs`, `test_package_26_economy.mjs`, `test_package_28_ops.mjs`, and `ops_drills.mjs`. New PlayMode test: `LiveOps_ShopGuildMonumentSupport`.

Not done yet:
- Real store products: no Google Play or App Store products, service accounts or shared secrets are set up, so only test receipts have been used.
- United Dynasty is off until three nations are playable.
- No GM web console: the GM tools are RPCs, called with a moderator account.
- The online server is prepared in `server/production/` (2026-12-13; its README has the steps): Docker Compose with HTTPS, random secrets, no developer tools, a closed console, a database copy every 6 hours and a tested restore. It ran as a local trial only; no server is rented yet. `check_online.mjs` checks a running server from the outside. Alerting and a launch-scale load test are still missing.
- Direct storage calls are refused (`refuseWriteStorage` etc. in `main.ts`, `test_security_storage.mjs`). Before, a new player could write their own kingdom with any amount of Gems before choosing a nation.
- `AndroidBuild.BuildOnlineApk` makes the phone build for the online server (HTTPS, fixed address, not a development build). It fills `Resources/online-server.json` for that build only.
- Nothing has been checked on a phone.

### Packages 35, 37 and 17: Hero Arena, anti-cheat and fraud, PvP planner (2026-12-11)

| Package | What was built |
|---|---|
| 35 Quick competitive PvP | `arena.ts`: a 5v5 **Hero Arena**. Teams have up to five owned heroes, the first two in front; empty places get level-1 Arena Recruits. Matchmaking reads the `arena_rating` leaderboard for a player within 100, 200, then 400 rating who is not a Guildmate or one of the last three opponents; with nobody near, a sparring team at 90–105% of your power stands in. The fight is seeded and runs on the server, so the result is the same on every read. A 20-round limit decides a tie by health share, and within 2% it is a draw. Rating is Elo (K 32). There are five tickets a day, and rewards are granted once per match, even on a retried request. A found match waits 5 minutes; if the player leaves, it is fought with the saved team (a disconnect is never a forfeit). Troops are never used. Client: Event Hub → **Hero Arena** (team picker, find, fight, round-by-round replay, history, top 5, defense log). |
| 37 Anti-cheat and fraud | `anticheat.ts`: rate limits on map actions (30 a minute, 600 an hour), purchases, chat, donations and the Arena, counted even when a call fails. Seven detectors: machine-regular march timing, map actions in 20+ of 24 hours, repeated rate-limit hits, three wins in a day on an undefended castle (an RMT feeder; the alert names both accounts), purchase velocity (stricter for accounts under 2 days old), two refunds in 30 days, and a store receipt sent from a second account. Thresholds can be changed in remote_config `anticheat`. Detection runs in shadow mode: alerts wait for a GM, and only a GM decision warns or restricts (map, PvP and Arena closed for 1–720 hours). The player is mailed and can appeal once; a lifted appeal counts as a false positive. `gm_ac_stats` gives the false-positive rate per detector; a detector is ready for automatic action only after 20 reviews under 5%. Client: Moderation → **Anti-cheat** (open alerts, appeals, false positives); Settings → Support shows the player's standing and the appeal box. |
| 17 Battle Planner (PvP) | `planner_pvp.ts`: `battle_plan_castle` predicts a castle attack from your latest scout report: exact defense with a Watchtower Lv.3 report, estimated by troop type at Lv.2, and rough below that. It flags missing, old or Anti-Scout-hidden intel, protection, repeat-attack limits, troops not at home and missing Hospital beds, and it applies presets. `battle_plan_rally` predicts a Citadel rally from the gathering rally, rally capacity, United Dynasty and the member minimum, and flags locked Citadels. Castle attack reports now record their factors, so `battle_explain` and `battle_replay` take a `pvpReportId`. Client: **Plan** on a rival castle and on each Citadel row, and **Explain last attack** on the Defense panel. |

New RPCs: `arena_view`, `arena_team_set`, `arena_find`, `arena_fight`, `standing_view`, `standing_appeal`, `gm_ac_alerts`, `gm_ac_review`, `gm_ac_appeal_resolve`, `gm_ac_stats`, `battle_plan_castle`, `battle_plan_rally`. Dev only: `dev_arena`, `dev_ac`. These existing RPCs now go through the rate limiter: `march_to_tile`, `march_dispatch`, `pvp_dispatch`, `scout_tile`, `rally_start`, `rally_join`, `shop_purchase`, `guild_chat_send` and `guild_donate`. Calls from dev bots are not limited.
New server suite: `test_package_35_37_17.mjs`. New PlayMode test: `Arena_PvpPlanner_AntiCheat`.

Not done yet:
- The legacy Colosseum endpoint is still there; the Arena does not replace or retire it.
- The Arena has no season reset or season rewards yet.
- No detector has been measured on real players. Enforcement stays with GM review until each detector has 20 reviews at under 5% false positives.
- Nothing has been checked on a phone.

### Packages 47, 33, 34 and 31: Guild Shop, Hero Banner, offer ladder, share and referral (2026-12-11)

| Package | What was built |
|---|---|
| 47 Guild Credits and Guild Shop | `guild_shop.ts`: Guild Credits are kept per member on the Guild record, so they are written in the same commit as the contribution. Rates: a Help 5, a donation 1 per 1,000 resources (up to 10), joining a Citadel rally 20, a Citadel win 50. Each contribution is keyed (help id, donation requestId, rally id), so a retry never pays twice, and a member earns at most 200 a day (the rest is counted as capped). The shop sells speedups, a Peace Shield, Bronze Scrap, Banner Scrolls and shards of the three Guild heroes with weekly limits that reset Monday 00:00 (UTC+7); the featured Banner Legendary's shard appears only while the banner is open. A purchase needs a `requestId` and is charged once. The last 30 entries are kept as history. Credits stay with the Guild if the member leaves. Client: Guild → **Shop**. |
| 33 Hero Banner | `banner.ts`: one featured Legendary every 14 days from a fixed schedule. Published odds: Legendary 1.6% (10 shards of the featured hero), Epic 13% (3 shards of a random earnable Epic), Rare 85.4% (2 shards of a random earnable Rare). Draw 80 is always a Legendary if none came before; the counter carries between banners and is shown on screen. A draw costs a Banner Scroll or 150 Gems (1,350 for ten), is replayed (not redrawn) on a retried `requestId`, is refused while Gems are owed after a refund, and is logged in the Gem ledger. Draws are saved on the account. The whole banner, and recruiting its Legendary, stays closed until the `banner` category passes the economy review; the fair-play report checks that each banner hero can also be earned (the Guild Shop shard). Client: Event Hub → **Hero Banner** (odds, pity, draw 1 or 10, reveal, Share). |
| 34 Monetization ladder | `economy.ts`: a first-purchase pack (US$0.99: 300 Gems, 10 speedups, the Founder Banner; only before any other purchase, once) and a monthly card (US$4.99: 300 Gems now and 60 a day for 30 days, claimed once a day with a `requestId`; renewable only in its last 3 days). The shop shows the ladder in order (first-purchase pack, monthly card, Battle Pass, hero pack) with price and the reason an offer is not available. A refund ends the card; restore brings back a running card but not a refunded one. Each category opens only after its economy review. Client: Shop → **Offers** with the daily claim. |
| 31 Share and referral | `share.ts`: after the player agrees once, `share_card` makes a card for a banner draw, a castle attack, the last Arena match or the Siege best. It names only the player's own castle ("a rival castle" otherwise) and comes with a WhatsApp link (`wa.me`), a TikTok hand-off through the phone's share sheet, and text to copy for Discord. Every player has a 7-character referral code. A code can be entered once, by an account at most 7 days old, and never your own; the new player gets a welcome gift by mail. When their Castle reaches level 5, both sides are paid once (versioned writes, so racing requests cannot pay twice), and a referrer is paid for at most 10 friends. Six redemptions of one code in a day raise a `referral_farm` anti-cheat alert. Client: **Share** on the banner reveal, the Arena and the Defense panel; Event Hub → **Invite friends**. |

New RPCs: `guild_shop_view`, `guild_shop_buy`, `banner_view`, `banner_draw`, `monthly_card_claim`, `share_consent`, `share_card`, `referral_view`, `referral_redeem`. Dev only: `dev_guild_credits`, `dev_banner`, `dev_referral`. New offer categories for the economy review: `banner`, `starter`, `monthly`; all three start closed.
New server suite: `test_package_47_33_34_31.mjs` (it opens the three categories for its run and closes them at the end). New PlayMode test: `GuildShop_Banner_Offers_Share`.

Not done yet:
- The 15-second siege highlight clip is not made; cards are shared as text and a link. The share link uses a placeholder domain.
- The share card is not rendered to an image file yet, and the TikTok hand-off has only been written for Android.
- Store SKUs `cod.starter` and `cod.monthly` exist only on the local test store; they are not set up in Google Play or the App Store.
- The banner, starter and monthly categories need the economy and fair-play review before they open.
- Nothing has been checked on a phone.

### Packages 48, 39, 41 and 40: Royal Court, War Front, Guild social and larger war modes (2026-12-11)

| Package | What was built |
|---|---|
| 48 Royal appointments | `royal.ts`: once a Throne War is won, the winning Guild's leader reigns. Four posts, each for one hour: Royal Chancellor (construction 10% faster), Grand Marshal (training 10%), Court Scholar (research 10%) and Royal Physician (recovery 20%). Players apply for whole hours up to 72 hours ahead, at most 3 upcoming slots each and one post per hour. Slots are shown in each player's own time zone, and the King sees the applicant's time too. The King, or one of up to 2 Royal Stewards, appoints or turns down. Appointing turns down the other applications for the same post and hour. The bonus counts only during the hour, and shows in the timer breakdown as "royal". A new reign clears every pending application and every appointment that has not started, and mails the holders. Client: Event Hub → **Royal Court**. |
| 39 Fortress War and KvK | `warfront.ts`: one engine for both. The Weekly Fortress War is Saturday 13:00 (UTC+7) for an hour: Guild leaders or Officers register (up to 8 Guilds), members join and fight over five forts. Each fort scores per minute while held and pays a capture bonus. KvK pairs Kingdoms of similar Might (`gm_kvk_match`, at least 2 active players each). It has a preparation phase in which timers earn points (1 point per 10 seconds of timer, at most 3,000 a day); the preparation winner gets +100. Marches take 2 minutes. Anti-point-trading: a capture scores nothing if the garrison was under 30% of the attacker, within 10 minutes of that side's last capture of the fort, or after the same pair of sides traded it twice. At the end every garrison and march comes home. 85% of the wounded can be revived free, and rewards are claimed once (the winner gets a Banner Scroll). |
| 41 Guild and hero social | `guild_social.ts`: the Guild Fortress (Leader or Officers lay the foundation; any member gives Timber or Gold, 100 = 1 point; levels at 1,000/3,000/6,000 give 1–3% faster timers to every member). Alliance Tech (Masonry, Drill, Field Medicine: up to Lv.5, paid from the Guild treasury, one at a time, Officers only). Both bonuses stop when a member leaves. Chat Translate between English, Indonesian and Malay uses a phrasebook (not machine translation; unknown words are kept), cached per message. Auto-join rallies with a saved troop mix and a daily limit. Hero lending to Guildmates for 24 hours, one borrower at a time, usable in the Arena. Mentorship (Castle 10 mentor, mentee in their first 14 days, up to 3 mentees; Castle 6/8/10 milestones paid once to each side). Seven historical hero bonds, each +10% Attack and Defense in the Arena; two of them use only earnable heroes. Client: Guild → **Social**, and **Translate** on chat messages. |
| 40 Larger war modes | `war_modes.ts`, on the package 39 engine, started by a GM (`gm_war_mode_start`, one run per mode at a time): Tri-Realm (exactly three Kingdoms), Grand Emperor (the Imperial Throne replaces the Crown Citadel; the winning side's top contributor is proclaimed Grand Emperor), Guild War Arena (two Guilds, three forts), Nations Cup (nations as sides), Naval Armada (harbours, 5-minute sailing), Equalized Championship (every troop counts 30 power, no research or heroes), Blood Moon (guards ×3, double points, no revival) and Imperial Invasion (everyone against an NPC Empire that holds the forts and retakes weak garrisons in waves that grow 25% each). Equal scores end in a draw with no winner bonus. `gm_war_mode_abort` brings every troop home, wounded ones included, mails the players and pays no rewards. Client: Event Hub → **War Front**, with a tab per mode. |

New RPCs: `royal_view`, `royal_apply`, `royal_decide`, `royal_steward`, `front_view`, `front_register`, `front_send`, `front_revive`, `front_claim`, `guild_social_view`, `guild_fortress`, `guild_tech`, `guild_chat_translate`, `guild_autojoin`, `hero_lend`, `guild_mentor`. GM: `gm_kvk_match`, `gm_war_mode_start`, `gm_war_mode_abort`. Dev only: `dev_royal`, `dev_front`, `dev_guild_social`.
New server suites:

```
cd Code/server && node test_package_48_royal.mjs
cd Code/server && node test_package_39_front.mjs
cd Code/server && node test_package_41_social.mjs
cd Code/server && node test_package_40_war_modes.mjs
```

New PlayMode test: `RoyalCourt_WarFront_GuildSocial`.

Not done yet:
- One server runs one Kingdom map, so a "Kingdom" in KvK and the realm modes is a player field (`realm`), and every side fights over the same forts. Real cross-server KvK needs a server per Kingdom and a shared battle server.
- War modes are pilots: each was started and settled in the test, but none has a schedule. A GM starts each one by hand.
- Chat translation is a small phrasebook; real machine translation needs a translation service.
- The war screens are lists; there is no battlefield map view.
- Nothing has been checked on a phone.

### UI Kit Standard v1 (2026-12-11)

| Item | What changed |
|---|---|
| One token source | `UI/UITheme.cs` holds the §22.3 tokens (Surface #0E1116, Frame #D4AF37, Text #F0E6D2, muted 70%, disabled 40%, Alert #D64545), nation accents, rarity colours, rich-text tags, sizes (header 34, body 24, label 26, number 28, tap 96, margin 48) and the current nation's three tokens. `UIKit` and `HudArt` colours are aliases. 239 hard-coded `<color=#…>` tags now use theme tags. Gold changed from (0.96, 0.78, 0.32) to #D4AF37 as §22.3 requires. |
| One frame language | `HudArt.Kit.cs`: primary (gold), secondary (dark bezel + gold rim) and danger (crimson trim) faces. `MockupStyle` maps to these; blue faces and the Indonesia-only frame, button and round face are gone. Adds the header motif per nation, the shared castle (stone, roof skin, banner) and a gear icon. |
| HUD | `KingdomScreen.Hud.cs`: the same HUD in City and World. Profile plate top-left (portrait, crest, [tag] name, Might, VIP, Kingdom #, time, Settings), chat top-center with an unread badge (status, not an alert), resource chips with per-hour production, tools under them (City tools: Build, Overview, Production, Academy, Military), marches, quest tracker above the one dock, actions and minimap bottom-right. The round dock button reads WORLD MAP in the City and CITY in the World. The CITY banner, back arrow, second tab bar and extra round buttons are removed. `AlertBadge` keeps at most two alert badges visible. |
| Nation select | `UI/NationSelectView.cs`: five identical cards (crest, accent trim, name, EN/ID tagline, shared castle, starter hero, state). Choosing swaps the header crest, header motif and accent hue only. Locked nations preview with "Coming soon". |
| Wonder | `KingdomMapView.ApplyWonderForm`: one shared model plus the winner's tokens (accent dome and rim, banners, crest). `throne.ts` `WONDER_FORMS` has labels for all five nations. |
| Server view | `kingdom_get` and the other kingdom views add read-only `production` (per hour), `vipLevel` and `realm`. Production uses the same function as passive income. The VIP table is a placeholder. |

New Unity tests: `UiKitThemeTests` (EditMode), `UiKit_HudConformance` and `UiKit_NationSelectTokens` (PlayMode). Evidence: [Evidence/ui-kit-v1](../Evidence/ui-kit-v1).

Not done yet: phone check at 1080p and 720p; AA contrast measurement; the chat widget on screens without the Kingdom HUD (battle, campaign); storage caps (the economy has none yet); the real VIP table; art for the China, Japan and Germany starter heroes.

### Packages 26, 21, 22, 20, 28, 32, 27/38: caps and VIP, city plots, nations, GM console, Battle Pass (2026-12-11)

| Package | What changed |
|---|---|
| 26 Economy | `server/src/vip.ts`: storage caps for food, timber, stone, ore and gold (20,000 base + 20,000 per Castle level + 50,000 per Vault level); passive income stops at the cap. The kingdom view sends `caps` and `vipNextAt`. Real 15-level VIP table. VIP points come only from a free daily login streak (30 + 10 a day, max 100) via `vip_claim`, which also opens a daily VIP chest (gold, speed-ups). Perks are convenience only: a 3rd builder at VIP 6, more guild helps, a bigger help cut, and up to 5% off convenience items in Gems. A new fair-play check, `vip_convenience_only`, fails if any perk touches combat. Client: resource chips read `amount / cap` and say "Full" in the warning colour; VIP panel (`KingdomScreen.PassVip.cs`). |
| 21 City | The City map shows Watchtower, Embassy, Quarry, Vault, Academy, Ore Mine, Tavern, Market, Siege Workshop and War Pavilion. Each plot appears at its Castle unlock level and opens the building panel. Plot positions are estimates until final city art. |
| 22 Progression | The Gear tab can equip a piece to the lead hero or take it off. |
| 20 Nations | China, Japan and Germany are open. Each has a starter hero with an Ultimate (Qin Shi Huang, Toyotomi Hideyoshi, Siegfried), a Chapter 1 stage and three Chapter 2 stages, and a per-nation advisor name. Heroes without art show the crest and initials (nation cards and the HUD portrait). United Dynasty stays off (`DEFAULT_RALLY_ELIGIBLE` is Indonesia and Malaysia only). |
| 32 Live-ops | `server/src/liveops.ts`: 28-day seasons (season 1, "The Shattered Crown", started 2026-11-30); Battle Pass with 30 tiers × 200 XP, free and premium tracks, XP from daily quests (2 per activity point) and from 3 weekly challenges per chapter (300 XP each), and a season finale reward. Remote config (`liveops_season`, `ab_tests`, `united_dynasty`) is set through `gm_config_get` / `gm_config_set`, which whitelist the keys, validate values and write the audit log. A/B test `shop_ladder_order` assigns players by hash and counts exposures and conversions. `gm_economy_dashboard`: players, active players in the last 24 h, Gem sources and sinks, ledger drift, players at the cap, revenue, ARPDAU, payer mix, pass owners and A/B rates. The premium pass is a `pass` shop category, so it stays closed until a GM review approves it. |
| 28 Operations | `tools/gm-console/index.html`: a static GM web console. It signs in a moderator by device id over the Nakama HTTP API and covers the dashboard, remote config, player lookup and economy log, compensation grants, offer-category review, live events (publish and roll back), support tickets, crash and error telemetry, and the audit log. Serve it locally, for example `python3 -m http.server 8765 --directory Code/tools/gm-console`, rather than opening the file directly. |
| 27/38 | EditMode `UiKitThemeTests.TextTokens_MeetAaContrast`: every text token on every surface step, and button labels on both button faces, reach WCAG AA 4.5:1. The lowest are muted text on SurfaceHigh (5.96:1) and error text on SurfaceHigh (5.33:1). |

New RPCs: `vip_view`, `vip_claim`, `pass_view`, `pass_claim`, `pass_challenge_claim`, `season_finale_claim`, `liveops_config`, `gm_config_get`, `gm_config_set`, `gm_economy_dashboard`, plus the dev-only `dev_vip` and `dev_pass`. New server suite: `test_package_20_26_32.mjs`. New PlayMode test: `Progression_ChinaCapsVipPass` (screenshots 140–143 in [Evidence/packages-20-26-32](../Evidence/packages-20-26-32)). Results on 2026-12-11: server suites 32/32 pass; EditMode 35/35; PlayMode 29/30 in the full run, the one failure was a wrong VIP threshold in the new test, fixed and re-run green with the HUD, nation and city tests (5/5).

Not done yet: phone check at 1080p and 720p, 30 FPS on a low-spec device, and install size; final art for the new heroes and the city plots; the chat widget on battle and campaign screens.

**Castle placement (2026-12-11).** New castles claim a cell in the `castle_cells` index: 3×3 cells, one castle each, written create-only so two sign-ups can never take the same spot. A spot is checked by reading the 5×5 block of cells around it, not every castle. Up to 300 per-player sample spots are checked in batches; if all are taken, one scan of the index finds any remaining gap in the Starter Lands. When the ring is truly full, `choose_nation` returns "The Starter Lands are full" instead of stacking castles on one point; 81 old castles had been stacked at (300, 540) that way. The index is built once at server start from the existing castles. Timing on a local database with about 3,700 castles: 30 simultaneous sign-ups take 3.7 s, down from more than 10 s and a dropped connection.

**Map reads (2026-12-11).** `map_view`, `get_world_map`, the GM lookup by castle name and the economy dashboard no longer list every castle. They use one bounded SQL query on `world_castles` (a bounding box, then an exact distance check). `get_world_map` now returns the base tiles plus the castles within 60 of the caller's castle; `march_to_tile` on a castle id still answers "PvP castle attacks require War mode". The old list stopped at 5,000 castles, so bigger Kingdoms lost castles from the map; the query has no such limit. A castle stacked on another player's spot by the old placement code moves to a free Starter Lands spot the next time its owner opens the map. The dashboard reports `totalCastles` and `starterLands.fillPercent`; the GM console flags 95% and up. Opening a second Kingdom when the Starter Lands fill up belongs to package 46 (Kingdom health), and until then sign-up answers "The Starter Lands are full". After this change all 32 server suites pass; `test_package_39_front` needed a test fix (its random realm numbers could collide with an earlier run).

**Kingdom overflow, package 46 part (2026-12-11).** `src/realms.ts`. A player's Kingdom is `state.realm` (missing means 1). `choose_nation` places new castles in the open Kingdom from the `kingdom_registry`. When no Starter Lands spot is left there, or the GM cap is reached, the next Kingdom opens; simultaneous sign-ups agree on it through a versioned write. Per Kingdom: world castles (`realm` field), castle cells, tile states, the public march index, Throne War, Central Wonder, Royal Court, Chronicle and leaderboards. Kingdom 1 keeps the old keys; Kingdom N prefixes keys with `kN_` (boards use `_kN`). Guilds take their founder's Kingdom: the Guild list, joining and accepting are limited to it, and PvP refuses castles in another Kingdom. The settler runs each Kingdom's Throne War. GM: `gm_kingdoms` lists the Kingdoms and sets `cap` or `open`, and is audited. `dev_front { realm }` and dev bots move the castle with the player. Test: `test_package_46_kingdoms.mjs`; it sets a cap, signs up into a new Kingdom, checks that maps, PvP, Guilds and boards are kept apart, then restores the registry. Not built yet: Steam, cross-play and cross-save, migration between Kingdoms, merges, a client Kingdom picker, per-Kingdom Fortress War and chat. Local note: the castles of about 3,960 test accounts were deleted from the map on 2026-12-11, at the user's request (backup: `Evidence/local-db-cleanup-2026-12-11/castles_before_cleanup.tsv`). Placement now also re-reads the neighbouring cells after a claim and gives the spot back if another castle was claimed closer than 5 at the same moment; package 46's test found two simultaneous sign-ups 4.12 apart before this. Results: 32 of 33 suites passed in the full run; after the fix, `test_package_46_kingdoms`, `test_milestone_a`, `test_e2e` and `test_milestone_c_settler` pass.

**Package 46, the rest (2026-12-11).**
- **Border Charter migration:** `kingdom_info` and `kingdom_migrate` (in `realms.ts`); the item is `item_border_charter`. The limits live in the Kingdom registry, and GMs set them with `gm_kingdoms { migration }`. The defaults (5,000,000 Might, 7 days in a Kingdom, 30-day cooldown) are placeholders: the design says only "within age/power limits". A move also requires no Guild, no marches out and no troops on their way to the castle. The castle moves to a free Starter Lands spot. Old leaderboard rows, bookmarks, Guild applications and unstarted Royal Court appointments are cleared. A repeated `requestId` answers the same and spends one charter.
- **Merge:** `gm_kingdom_merge { from, into, dryRun, limit }` closes `from`, then moves its castles in batches (players with marches out wait for the next call), and its Guilds when it is empty. Each move is recorded in `kingdom_merges`. `gm_kingdom_merge_rollback { from, into }` puts castles back on their old spots and Guilds back, then reopens `from`. Merges are refused during a Throne War battle. Every step is in the GM audit log.
- **Fortress War:** each Kingdom has its own weekly war; the current-event pointer is per Kingdom. KvK and the other war modes still span Kingdoms.
- **Guild list:** `guild_list` now reads the caller's Kingdom's Guilds with one query. The old list stopped at 500 Guilds.
- **Cross-save and Steam:** `account_links` in `platform.ts`. The client has `LinkSteamAsync` and `SignInWithSteamAsync` (Nakama Steam auth). They take the Steamworks session ticket, which only a PC build with the Steamworks SDK can produce. The server needs `social.steam.app_id` and `social.steam.publisher_key`. Cross-play needs no extra server code: phones and PC use the same server and Kingdoms.
- **Client:** the "Kingdoms" tool (`KingdomScreen.Kingdoms.cs`) lists Kingdoms, shows the Border Charter rules and count, and moves the castle. The world overview title names the player's Kingdom.
- **Load test:** `node load_test_kingdoms.mjs [players] [rounds]`. On this Mac with local Docker, 300 players signed up at once in 3.5 s (choose_nation p95 2.8 s), then 3,600 read calls ran at about 510 calls/s (p95 under 0.9 s), with no errors. This is not a production capacity figure.
- **Tests:** `test_package_46_migration.mjs` (migration, limits, Guild rule, Fortress War per Kingdom, merge, rollback, account links) and the PlayMode test `Kingdoms_ListAndBorderCharter` (screenshots 150 and 151 in `Evidence/package-46`).
- **Database pool:** under the load test, Nakama's default pool (100) used every Postgres connection (`max_connections` 100), so even `psql` was refused. The local `docker-compose.yml` now sets `--database.max_open_conns 80 --database.max_idle_conns 40`. On staging and production, keep Nakama's pool below Postgres `max_connections` minus admin and backup connections.
- **New Kingdom numbers:** a new Kingdom opens after the highest one ever opened, skipping merged ones, even if a GM pointed `open` back at an older Kingdom.

### Packages 45, 44, 43, 42 and 36: items and commerce, expansion, PvE, map tactics, SEA languages (2026-12-11)

Local server and Unity Editor only. Nothing here has been checked on a phone, and no plan checkbox is ticked.

| Package | What is built | Server file | Test |
|---|---|---|---|
| 45 Items and commerce | `signature_items` lists all 40 catalog items with their state; 18 are live (Phantom Banner, Weather Horn, Dynasty Charter, Shadow Cloak, War Drum, Scout Hawk, Builder Contract, Relic Compass, Sanctuary Bell, Caravan Permit, Battle Elixir, Monster Lure, Fortune Incense, Rebirth Scroll, Outpost Banner, Royal Vault Lock, Guardian's Seal and the Border Charter). Web top-up: `web_topup_paid` is server-to-server only, the order is HMAC-signed (`COD_WEB_TOPUP_SECRET`), and Gems are granted once. Creator codes are recorded on each purchase; `gm_commerce` reports granted vs refunded per code. Both are off until a GM opens them. | `signature_items.ts`, `commerce.ts` | `test_package_45_items.mjs` |
| 44 Expansion | GM switches (`gm_expansion`), all off by default: Castle 26–30, Tier 5 research at Castle 30, Hero Awakening (`hero_awaken`), capture and ransom (`hero_ransom`, `ransom_claim`), replays (`replay_view`), returning-player gifts (`comeback`), Kingdom Gazette (`kingdom_gazette`). | `expansion.ts` | `test_package_44_expansion.mjs` |
| 43 PvE and collection | Guardian Beasts (`beast`), Trial of Ages (`trial_of_ages`), Hall of Relics and Ancient Ruins (`relics`), Royal Decrees (`royal_decree`, King only), Nation festivals (`festival`, windows set with `gm_festival`). Beast and decree bonuses apply in fights, production and research timers. | `pve.ts` | `test_package_43_pve.mjs` |
| 42 Map tactics (pilot) | 36 weather regions (fog hides marches more than 25 away, monsoon slows them 25%), `weather_horn`, high ground (+10% garrison defense), Guild outposts on passes (`outpost_claim`, 15% faster through the pass), `world_boss`, `monster_lure`, trade `caravan` between Guildmates. The map's `overlays.tactics` carries all of it. | `tactics.ts` | `test_package_42_tactics.mjs` |
| 36 SEA languages | Settings offers EN, ID, MS, VI, TH and Filipino. MS/VI/TH/Filipino are drafts of 65 core labels (`LocSea.cs`); the rest falls back to English. No font is bundled: Thai and Vietnamese use the phone's fonts. | client `UI/Loc.cs`, `UI/LocSea.cs` | EditMode `SeaLocales_CoverCoreKeysAndFallBack` |

Client: an **Adventure** tool (tabs Beast, Trial, Relics, Festivals, Boss, News) in `Map/KingdomScreen.Adventure.cs`; PlayMode `Adventure_TabsBeastTrialBoss` (screenshots 152–154 in `Evidence/package-42-45`). Dev-only RPCs: `dev_web_order`, `dev_expansion`, `dev_pve`, `dev_tactics`.

**Update (2026-12-12):** a **Field** tool (`Map/KingdomScreen.Field.cs`, tabs Court, Heroes, Items, Tactics, Replays) covers the RPCs that had no screen: `royal_decree` (the King proclaims; cooldown shown), `hero_awaken`, `hero_ransom` / `ransom_claim`, `signature_items` and `creator_code`, `field_view` (new: weather at your castle, passes and holders, your lures, Guild flares, incoming caravans, Guildmates, tactical item counts) with `weather_horn`, `outpost_claim`, `monster_lure`, `caravan`, and `replay_view` from castle-battle reports. Four more catalog items are live (22/40): Timekeeper's Hourglass (#19, `boosts_resume`), Signal Flare (#22, in `overlays.tactics.flares`), Guild Muster Notice (#37, `guild_muster`, Muster button on the Operations Board), Wonder Chronicle Seal (#40). Test: `test_package_45b_items.mjs`; PlayMode `Field_CourtTacticsItems` (screenshots 155–157). **Second pass:** a Guild tab (Royal Ceasefire Pact #12 via `ceasefire {action: propose|accept|decline, guildId}`, enforced in `pvp_dispatch`; Supply Drop Beacon #32 via `item_use` and `supply_drop {claim}`; server file `items_guild.ts`, test `test_package_45c_items.mjs`), and the world map now draws `overlays.tactics` (fog/monsoon tint, outposts, lures, boss, flares) with placeholder shapes in `KingdomMapView.BuildTactics` (screenshot 158). 24/40 catalog items are live. The Bag now asks for the choice an item needs before using it: a Nation for the Dynasty Charter, a hero for the Rebirth Scroll, and the map-view centre for the Signal Flare (PlayMode `Bag_SignalFlarePicker`). **Third pass (package 42):** `map_world.ts` — Royal Highways (`highwayFactor` in `marchTactics`, 30% faster on the road part of a route), Buff Shrines (`shrine {shrineId, troops}`, Wisdom +10% research, Valor +5% attack, 8 hours, synced onto the castle by `syncShrines`), Neutral Tribes (`tribe_scout {x, y}`, six hidden villages with rumors, one gift each); `overlays.tactics` carries `shrines` and the viewer's found `tribes`; Field → World tab; test `test_package_42b_world.mjs` (screenshot 160). **Items 5/10/31/39:** KvK Revival Scroll (`kvkRevivalArmed`, read in `kvk_battle_clash`), Soul Link Stone (lead hero's level in `huntConditions`), Mercenary Contract (+1,000 Infantry in `defensePower`, no wounds), Heritage Dossier (opens the Chapter 1 dossier); test `test_package_45d_items.mjs`. 28/40 catalog items are live. Fixed on the way: PvP march ids now include the target (`pm_<user>_<target>_<time>_<seq>`); the sequence counts per target, so attacks on two castles in the same second shared one id and one march could stay outbound. **Items 18/20/36:** Tactical Retrain Scroll (`item_use {from, to}`, `settleRetrain` on load; Bag `ShowRetrainPicker`), Wall Trap Blueprint (`wallTrapArmed`, read in the castle battle), Siege Practice Writ (`siege_practice_start` / `siege_practice_finish`, `practiceWrits` in `siege_modes`, "Practice tomorrow" button); test `test_package_45e_items.mjs`, PlayMode `Bag_RetrainPickerAndSiegePractice`. 31/40 catalog items are live. **Item 6:** Mentor Summon Token (`daily_siege_start {mentor: true}` adds the borrowed hero as a trial hero for one run; `mentorTokens` and `mentorHero` in `siege_modes`; "Mentor" button); test `test_package_45f_items.mjs`. 32/40 catalog items are live.

Not built yet: a web shop page and payment provider, final weather art on the map, 3D art for the Living Throne Room, and native review of every non-English language. The 8 remaining catalog items, Blitz Kingdoms, the roster toward 90 heroes and nine Nations, bridges, aquatic routes and the Living Throne Room are now built; see the next section. Numbers (beast bonuses, trial power curve, boss HP, festival gifts, outpost speed) are first-pass values for the design team.

### KvK Clash of Realms: themed prep days, War Buff, Unity Lock, Cross-Realm Teleport, MVP titles, seed brackets (2026-12-15)

Tested on a local Nakama 3.37 in Docker. The client C# was not compiled here: **no Unity Editor, PlayMode or device run yet.** One GM switch, off by default: `clash`.

| Part | Server | Client | Test |
|---|---|---|---|
| Themed preparation days | `kvk_clash.ts`: each day has a theme (Building and Research, Troop Training, Healing and Revival); timers of that theme score double KvK preparation points | the KvK panel names today's theme, with a 2-side preparation bar | `test_package_61_clash.mjs` |
| War Buff | the Kingdom that wins the preparation strikes forts with +10% for the whole battle; written to the event log | "carries the War Buff" line in the KvK panel | same |
| Unity Lock | while the KvK battle is on, `pvp_dispatch` refuses castle attacks inside a Kingdom that is in the KvK | the server message as a toast | same |
| Cross-Realm Teleport | `kvk_teleport {}` moves a member's castle into the rival Kingdom for the battle: it shows on the rival map with `enemyTag` "K#", and marches to the forts take half the time. `{home: true}` brings it back; it goes home by itself when the battle ends | **Teleport** / **Go home** button in the KvK panel; a crimson [K#] nameplate on the map | same |
| No points for farm alts | a fort taken by a castle under level 10 pays no KvK points | the event log says why | same |
| MVP titles | when the battle ends: Top Prep Contributor, Top Rally Leader (most forts taken) and Top Garrison Defender (most attacks repelled in a garrison) hold the title for 14 days and get 100 Gems by mail | MVP line in the KvK panel | same |
| Seed brackets | `gm_kvk_match` pairs only Kingdoms of the same bracket by Might (A 20M+, B 5M+, C 1M+, D) | none (GM tool) | same |

Dev/GM: `gm_expansion {flags: {clash: true}}`.

Unity checks to run on a Mac: EditMode and PlayMode as before, then by hand the KvK panel in the preparation (theme line, preparation bar) and in the battle (War Buff line, Teleport and Go home), a rival castle with the crimson [K#] nameplate on the map, and the MVP line after the battle.

### The glory of the great wars: War Report Cards, Rally Break, Golden Trophy, Supreme and Grand Emperor (2026-12-15)

Tested on a local Nakama 3.37 in Docker. The client C# was not compiled here: **no Unity Editor, PlayMode or device run yet.** Two GM switches, both off by default: `glory` (cards, Rally Break, Trophy, Supreme Emperor) and `emperor` (the Grand Emperor's reign). Truce badges need `rivalry` for the pacts.

| Part | Server | Client | Test |
|---|---|---|---|
| War Report Cards | `war_glory.ts`: when any war-front event ends, each member gets a card (place, win, points, forts taken, troops sent, wounded, rank, title War Hero / Vanguard / Soldier / Reserve, and a ready share text); the last 5 are kept. `war_report_card {}` | Event Hub → **War Report Cards**, each with **Copy to share** | `test_package_60_glory.mjs` |
| Rally Break (Crown Points comeback) | in a Tri-Realm or Grand Emperor War, a fort holder that repels an attack of at least half its garrison's power takes 10% of the attacking side's points, at most once per attacking side every 10 minutes; written to the event log and the attacker's report | war-front log; a 3-way score bar in the war-front panel | same |
| Truce badges | `front_view` sides carry `truce` (active or breaking) and `truceEndsAt` from a Kings' Council pact | a Truce badge beside the rival's score, or the betrayal countdown | same |
| Golden Tri-Realm Trophy | the Kingdom that wins a Tri-Realm War keeps the Trophy in its capital for 30 days; `map_view.glory.trophy`; written to the Chronicle of all three Kingdoms | a gold trophy on the map near the centre | same |
| Supreme Emperor | the winning Kingdom's King (or its top fighter, with no King) is Supreme Emperor for 30 days: crown castle skin (`castles[].skin = "supreme"`) and +5% gathering and training for every lord of the three Kingdoms | gold aura and "Supreme Emperor" on the castle; a notice across the map | same |
| Grand Emperor reign | the Grand Emperor (package 40) reigns 90 days: emperor castle skin and a notice on every Kingdom's map; `grand_emperor {title, userId or name}` gives Global Royal Titles for 24 hours (5 a day, 2 of them debuffs: Imperial Favour, Imperial Champion, Court Jester, Keeper of the Royal Geese); `{gift}` sends an Emperor Gift Chest (5,000 Gold and two speed-ups, 10 a day); `{festival}` starts the Global Festival once a reign (+15% gathering and training for everyone for 24 hours); the Hall of Emperors keeps every emperor | Event Hub → **Grand Emperor**: reign, your title, a name box with Give, Gift Chest and Global Festival, the Hall of Emperors | same |

Dev/GM: `gm_expansion {flags: {glory: true, emperor: true}}`; `dev_glory {clear | titleAgeSec | festivalAgeSec}`.

Unity checks to run on a Mac: EditMode and PlayMode as before, then by hand the war-front panel in a Tri-Realm War (score bar, Truce badge, the "broke the rally" log line), Event Hub → War Report Cards after a war (Copy to share), the gold trophy and the emperor notice on the map, the castle aura of the Supreme and Grand Emperor, and Event Hub → Grand Emperor as the emperor (a title, a gift, the festival).

### The wilds: Kingdom Biomes, tribe warbands, Behemoth Lairs (2026-12-15)

Tested on a local Nakama 3.37 in Docker. The client C# was not compiled here: **no Unity Editor, PlayMode or device run yet.** Each part is behind its own GM switch (all off by default): `biomes`, `mercenaries`, `behemoths`.

| Part | Server | Client | Test |
|---|---|---|---|
| Kingdom Biomes | `wilds.ts` with `tactics.ts`: every Kingdom is an Archipelago, a Highland or a Frontier (by its number). Archipelago: more monsoon, sea routes 10% faster. Highland: more fog, land marches off the highways 10% slower. Frontier: no monsoon, land marches 10% faster. `field_view` adds `biome {id, name, rules}` | the weather panel names the biome and its rules | `test_package_59_wilds.mjs` |
| Tribe warbands (Minor Tribe Alliances) | `tribe_alliance {}` lists the tribes your scouts found; `{hire: tribeId}` pays 15,000 Gold for a warband (your castle level × 600 power) that waits 2 hours and joins your next attack or war-front strike, once a day | Event Hub → **Tribe Warbands**: tribes with Hire, the waiting warband | same |
| Tribes taking sides in a Tri-Realm war | `front_tribe_bid {kind, gold}` (1,000 to 100,000 Gold) in a war-front event with 3 or more Kingdoms. The highest total wins the tribes: +10% on that Kingdom's fort strikes. The Kingdom in last place counts its bids twice (comeback). Written to the event log | the war-front panel shows who holds the tribes, with a **Bid 10,000 Gold** button | same |
| Behemoth Lairs | two lairs on the map (the Leviathan's and the Volcanic Garuda's). A Guild leader or officer calls a 30-minute hunt with `behemoth {call}`; members strike twice each with `{attack, troops}`. It takes 10 hunters to tame the beast; each strike pays Gold, taming pays 20,000 Gold and 30 Gems to each hunter (`{claim}`) and is written to the Chronicle | lair markers on the map; Event Hub → **Behemoth Lairs**: health bars, Call hunt, Strike, Claim, Summon | same |
| Summon in the Throne War | `behemoth_summon {lairId}` in the battle phase, once per Guild per war, uses up the tamed beast: the Leviathan adds 600 war points, the Volcanic Garuda burns 30% of the throne holder's garrison and adds 300 | Summon button in the Behemoth panel | same |

Dev/GM: `gm_expansion {flags: {biomes: true, mercenaries: true, behemoths: true}}`; `dev_behemoth {lairId, addHunters, hp, endHunt}`.

Unity checks to run on a Mac: EditMode and PlayMode as before, then by hand the biome line in the weather panel, the lair markers on the map, Event Hub → Tribe Warbands (hire after scouting a tribe, then attack a castle), the tribe bid button in a Tri-Realm war front, and Event Hub → Behemoth Lairs (call, strike, claim, and Summon during a Throne War battle).

### A living map: Guild territory, smoking castles, live battles, border timelapse (2026-12-15)

Tested on a local Nakama 3.37 in Docker. The client C# was not compiled here: **no Unity Editor, PlayMode or device run yet.** The map views are on for everyone; only the territory defense bonus is behind the GM switch `territory` (off by default).

| Part | Server | Client | Test |
|---|---|---|---|
| Guild territory | `map_life.ts`: the Kingdom is cut into 50×50 squares; a Guild with 2 or more castles in a square (and more than any other Guild) holds it, in the colour of its leader's nation. Recomputed at most every 10 minutes. `map_view` adds `territory {size, cells, bonus}`. With `territory` on, a castle inside its own Guild's territory defends with +5% | tinted squares with the Guild tag on the map | `test_package_58_map.mjs` |
| Border timelapse | one frame of the borders a day, the last 10 kept; `kingdom_chronicle` adds `timelapse` | Kingdom Monument → Chronicle → **Border timelapse** plays the frames over 10 seconds | same |
| Smoking castles and shield timers | a castle that falls smokes on the map for an hour (`burningUntil`); every castle shows when its protection ends (`shieldUntil`) | smoke and embers over the castle, a blue "Shield until HH:MM" plate | same |
| King's statue | the reigning King's castle has `statue: "king"` | a gold statue beside the castle | same |
| Heroes and flags on marches | marches carry the lead hero (`heroId`); attack lines too | hero name above the march and a nation flag | same |
| Live battles | every castle attack in the last 5 minutes near the view is in `map_view.clashes`, with both sides' power, heroes, nations, losses and the winner | crossed swords on the map; a tap opens the battle with two health bars that drain to each side's losses | same |

Dev/GM: `gm_expansion {flags: {territory: true}}`; `dev_territory {placeAt: {x, y} | shiftDays | recompute}`.

Unity checks to run on a Mac: EditMode and PlayMode as before, then by hand two castles of one Guild close together (territory square and tag), a castle you beat (smoke for an hour, shield plate), a march with its hero name and flag, tapping the crossed swords right after an attack (health bars), and the Border timelapse button in the Monument.

### Kingdom rivalry: Spirit of Resistance, Kingdom Relics, Hall of Fame, Kings' Council (2026-12-15)

Tested on a local Nakama 3.37 in Docker. The client C# was not compiled here: **no Unity Editor, PlayMode or device run yet.** Every effect is behind the GM switch `rivalry` (off by default).

| Part | Server | Client | Test |
|---|---|---|---|
| Spirit of Resistance | `rivalry.ts` with `pvp.ts`: a lord whose castle falls gets +15% home defense for 24 hours (`resistanceUntil`), named in the defense report | Kings' Council panel shows it with its end time | `test_package_57_rivalry.mjs` |
| Underdog Resistance | `warfront.ts`: in a war-front event with 3 or more Kingdoms (Tri-Realm), a fort whose holder is struck by two different rivals within 10 minutes defends with +25%, written to the event log | event log | same |
| Kingdom Relics | Each Kingdom has a Regional Relic (+5% Gold and gathering for its lords while at home). When a KvK settles, the winner claims the loser's Relic for 14 days; a Kingdom counts at most 3 (15%). Counted once per event; written to both Chronicles | Kings' Council panel: our Relic, the ones we hold, the bonus | same |
| Win-Streak Hall of Fame | KvK wins, losses, draws, current and best streak per Kingdom; the last 8 results | top 5 in the Kings' Council panel | same |
| Kings' Council and pacts | `kings_council {}` shows the Council; a reigning King joins on first open. `{text}` posts (200 characters, 50 kept, only Kings read them). `{propose: realm}` offers a 4-hour Non-Aggression Pact (open 1 hour), `{accept|decline: id}` answers, `{breakPact: id}` gives 30 minutes' warning. Pacts are public. While a pact stands, the two Kingdoms cannot send troops to each other's forts in war-front events, and a march on the road turns home | Event Hub → **Kings' Council**: pacts with Sign, Decline and Break, Offer pact per King, messages and a text box | same |

Dev/GM: `gm_expansion {flags: {rivalry: true}}`; `dev_rivalry {clearCouncil | pactShift | resistanceAgeSec | relicAgeSec}`.

Unity checks to run on a Mac: EditMode and PlayMode as before, then by hand the Kings' Council place button (third row of the Event Hub places), the panel for a lord and for a King (two accounts, `dev_royal`), offering and signing a pact, and that the War Front refuses a strike on the other Kingdom's fort while the pact stands.

### The King's realm: Outer Sanctums, King's Heritage Blessing, Royal Reward Chests (2026-12-15)

Tested on a local Nakama 3.37 in Docker. The client C# was not compiled here: **no Unity Editor, PlayMode or device run yet.**

| Part | Server | Client | Test |
|---|---|---|---|
| Outer Sanctums | `royal_realm.ts` with `throne.ts`: four Sanctums (North, East, South, West) stand 115 from the Wonder. `throne_march {target: 'sanctum_north', troops}` marches on one (default target is still the Wonder); the fight is the same as at the Wonder. A Guild earns 1 point per 2 seconds it holds each Sanctum, on top of the Wonder's 1 point a second. `throne_withdraw` brings troops home from the Wonder and the Sanctums; the close of the war sends every garrison home. `throne_war` lists `sanctums` and `sanctumRule`; `map_view` adds `wonder.sanctums` | four Sanctum buttons in the Throne War panel; Sanctum rings tinted by the holder's nation on the map | `test_package_56_realm.mjs` |
| King's Heritage Blessing | GM switch `blessings` (off by default). While a King reigns, every lord of the Kingdom gets the bonus of the King's nation: Indonesia march 10% and gathering 15%, Malaysia garrison 10% and Gold 10%, China research 10% and attack 10%, Japan infantry 10% and training 10%, Germany cavalry 10% and garrison 5%, Thailand training 10% and Food 10%, Vietnam garrison 10% and gathering 10%, Turkey Gold 10% and construction 10%, Britain march 10% and research 5%. Hooked into timers, production, gathering, march speed and castle battles | King's Realm panel shows the active blessing and the list | same |
| Royal Reward Chests | `royal_realm {}` shows the King, the blessing and 5 chests per reign; `{chestTo, requestId}` lets the King give one (2,000 Gold, 5,000 Food, 5,000 Timber, 20 Gems) to a lord who fought in that Throne War, one each. The gift is mailed and written to the Chronicle | **King's Realm** place: candidates with Give chest | same |

Dev/GM: `gm_expansion {flags: {blessings: true}}` turns the blessing on; `dev_royal {clear: true}` ends a test reign.

Unity checks to run on a Mac: EditMode and PlayMode as before, then by hand the four Sanctum buttons and Withdraw in the Throne War panel, the Sanctum rings on the map, the King's Realm panel (blessing text, Give chest as the King), and that the 4-per-row place buttons fit.

### Spoils of war: Gather Orders, Battlefield Gem Mines, Nemesis and Vengeance (2026-12-15)

Tested on a local Nakama 3.37 in Docker. The client C# was not compiled here: **no Unity Editor, PlayMode or device run yet.**

| Part | Server | Client | Test |
|---|---|---|---|
| Gather Orders | `war_spoils.ts`: `gather_order {marchId, runs, requestId}` puts a repeat order on a gathering march (1 to 5 more runs, default 5); `{cancel: orderId}` ends it; `{}` lists orders. When the march gets home (`settleMarches` calls `noteOrderReturn`), the next `map_view` or `gather_order` sends the same troops again to the same tile or, if it is taken or empty, the nearest free tile of the same kind within 150 of the castle, leaving from the moment the march got home (up to 12 hours back). One order per lord, two from Castle Lv.10, free for everyone. A recalled march ends its order; a mail reports the total when it ends. `marchView` carries `ordered` | **Repeat** / **Stop** in the march list; "repeats" in the march line | `test_package_55_spoils.mjs` |
| Battlefield Gem Mines | `recordClash` opens a mine when an area of the War Heat-Map gets its third clash in 24 hours (one mine per area per 12 hours, 3 open per Kingdom, stored in `war_spoils`). `war_spoils {mineId, troops}` strikes from the castle (3 strikes each, 10% wounded; guard 15,000, then the holder's strike, tiring 1% a minute to half); the holder earns 1 Gem per 5 minutes (60 cap) and the last holder 10 more; `{mineId, collect}` after it closes. `overlays.tactics.spoils` and `war_front.mines` | purple Gem Mine markers on the map; Field > Front > **Mines · Foes** with Strike, Collect and Go | same |
| Nemesis and Vengeance | In `pvp.ts`, every castle battle marks the attacker on the defender (`foes`, 10 kept). Two attacks within 72 hours make a Nemesis: the defender's report says so. An attack on your Nemesis gains 15% (`factors.vengeance`, report line); a win settles it, counts `vengeanceServed` and marks a "took vengeance" clash on the heat map. `war_front.nemeses` lists them with castle coordinates | Field > Front > Mines · Foes: Nemeses with Go | same |

Dev only: `dev_war_front {seed: {x, y, count}}` marks clashes (and opens mines); `dev_war_spoils {clearMines | mineAgeSec | foeAgeSec}`.

Unity checks to run on a Mac: EditMode and PlayMode as before, then by hand Repeat and Stop on a gathering march, a Gem Mine marker on the map, Field > Front > Mines · Foes (Strike, Collect, Go), and a Nemesis after two attacks from a second account.

### The living front: turn a march, Champion Duel, War Heat-Map (2026-12-15)

Tested on a local Nakama 3.37 in Docker. The client C# was not compiled here: **no Unity Editor, PlayMode or device run yet.**

| Part | Server | Client | Test |
|---|---|---|---|
| Turn a march | `frontline.ts`: `march_redirect {marchId}` lists up to 5 free tiles of the same kind (Food or Timber for gathering, monsters for a hunt) within 120 of where the march is now, with the new travel time; `{marchId, tileId, requestId}` turns it. Once per march, outbound only. The old tile is freed as a recall would; the new one is held; the path still starts at the castle so position, recall and the walk home follow the same timeline. `marchView` carries `redirected` | **Turn** next to Recall in the march list; a panel of tiles with load or win/too strong and arrival time | `test_package_54_front.mjs` |
| Champion Duel | `pvp_dispatch {kind: 'attack', duel: true}`. At the gate the two lead heroes duel (hero Might rolled between 85% and 115%); the winner's side gains 10% (attack power or defense total). No defending hero: the attacker wins by walkover. Both reports open with the duel line; `factors.duel`; each lord keeps a won/lost record | **Duel: on/off** on the attack panel | same |
| War Heat-Map | Every castle battle, ambush strike and duel is marked for 24 hours (`war_heat`, per Kingdom, 150 marks). `war_front` gives 50×50 areas by clashes, the hottest area, the last 8 clashes (yours marked) and your duel record; `overlays.tactics.heat` puts the top 12 areas on the map | Field > **Front** with Go buttons; red squares with "N clashes today" on the map | same |

Dev only: `dev_war_front {clear: true}` or `{ageSec}`.

Unity checks to run on a Mac: EditMode and PlayMode as before, then by hand Turn on a march, Duel on the attack panel, Field > Front, the red heat squares on the map, and that the 12 Field tabs still fit (tab text is 21 px).

### Jungle warfare: Ambush Camps, day and night, castle banners (2026-12-15)

Tested on a local Nakama 3.37 in Docker. The client C# was not compiled here: **no Unity Editor, PlayMode or device run yet.**

| Part | Server | Client | Test |
|---|---|---|---|
| Ambush Camp | `ambush.ts`: `ambush_camp {x, y, troops}` hides home troops in a forest within 60 of the castle for 6 hours (at least 100; one camp); `{dismiss: true}` calls them home. In `pvp.ts`, an attack whose straight route passes within 15 of the camp loses half the camp's forest power, capped at 25% of the attack by day and 35% at night; the camp loses 10% wounded each time and goes home after 3 ambushes. Both reports name the ambush; the battle record keeps `ambushCut`. Camp troops count in `troop_status` (`ambush`) | Field > **Camp**: forest spots near the castle with Camp 25% / Camp 50%, the camp's state and Call home; your camp on the map (only you see it) | `test_package_53_jungle.mjs` |
| Day and night | Western Indonesia Time, night 18:00–06:00, on `overlays.tactics.daylight`; night ambushes hit 50% harder | Field > Camp shows Day or Night and when it changes | same |
| Castle banners | `castle_banner {kind}`: Recruiting! (needs a Guild), Peace, please, Ready for war, Open to trade, Out hunting, Celebrating!; 12 hours, one change per 10 minutes, `kind: ""` lowers it. `map_view` castles carry `banner` | a speech bubble over the castle on the map; banner buttons in Field > Camp | same |

Dev only: `dev_ambush {endIn, moveCamp: {x, y}, bannerCooldown: false}`.

Unity checks to run on a Mac: EditMode and PlayMode as before, then by hand Field > Camp (camp, call home, banners), the banner bubble on castles and your camp on the map, and that the 11 Field tabs still fit.

### Map events: weather forecast, Gold Rush and Wandering Merchant (2026-12-15)

Tested on a local Nakama 3.37 in Docker. The client C# was not compiled here: **no Unity Editor, PlayMode or device run yet.**

| Part | Server | Client | Test |
|---|---|---|---|
| 24-hour weather forecast | `map_events.ts`: `map_events` (optional `forecastAt {x, y}`) and `field_view.field.forecast` list the weather spans for the next 24 hours, Weather Horns included | Field > **Events** shows the castle's forecast; the Tactics tab names the next weather | `test_package_52_map_events.mjs` |
| Gold Rush meteor | A meteor falls in the Guild Zones every 4 hours and burns for 90 minutes. `gold_rush {troops}` strikes it (guard 30,000; a holder's guard is their winning strike and tires 1% a minute to half; 3 strikes per lord; 10% of the troops come home wounded). Holding it earns 1,500 Gold a minute; the last holder adds 20,000 Gold and 2 Speedups (60m). `gold_rush {collect: true}` after it burns out. The lord who loses it gets a push (`events`) | Field > **Events**: Strike and Collect; the meteor on the map with its holder | same |
| Wandering Merchant | Camps in the Starter Lands for 2 hours every 6 hours with 4 of 9 offers (Speedup, resource packs, Peace Shield, Weather Horn, Monster Lure, Scout Hawk, March Recall) for Gold. `merchant_buy {offerId}`, each offer once per visit | Field > **Events**: Buy buttons; the merchant's tent on the map | same |

Dev only: `dev_map_events {reset, rushNow, burnOut, holderSince, merchantNow}`.

Unity checks to run on a Mac: EditMode and PlayMode as before, then by hand Field > Events (strike, collect, buy), the meteor and tent markers on the map, and the next-weather line in Field > Tactics.

### Legacy siege window, phone pushes, web shop and asset check (2026-12-14)

Tested on a local Nakama 3.37 in Docker. **No Unity Editor, PlayMode or device run yet.**

| Part | Server | Client | Test |
|---|---|---|---|
| Siege wins from older versions | Refused by default (no battle record). A GM sets `siege_legacy_reports` = `{"enabled": true, "until": <unix seconds>}` (at most 30 days ahead) in the GM console to accept them during an update; amount and range checks still apply | none | `test_package_49_gameplay.mjs` |
| Trial Legendary per Nation | `TRIAL_ATTACK_SHARE_BY_NATION` in `ftue.ts` (China 0.35, Japan 0.47, Turkey 0.45, others 0.5); all 9 Nations pass, see `balance_proposal.md` section 16 | none | same |
| Phone pushes (27/50) | `push.ts`: `push_register`, `push_unregister`, `dev_push` (dev only). Sends through Firebase Cloud Messaging; the settler sweep sends held pushes when quiet hours end and announces the daily event reset. Attack and scout from `pvp.ts`, rally from `citadel.ts`, mail from `guilds.ts` (one per 10 minutes). Last 20 pushes per player in `push_log` | `Game/PushTokens.cs` (Firebase code behind `COD_FIREBASE_MESSAGING`), Android channel `cod_alerts`, token sent again on a language change | `test_package_50_push.mjs` |
| Web shop (45/51) | `commerce.ts`: `web_shop_catalog` and `web_topup_lookup` (server key only), a Top-up ID per player, `shop_view.web` lists paid orders not yet added | Shop > Gems shows the Top-up ID and an **Add** button per paid order | `test_package_51_webshop.mjs` |
| Asset check | | Hang Tuah's portrait is cropped from his character sheet; three missing `.meta` files added | [asset_audit.md](asset_audit.md) |

**Turn on real pushes** (needs the owner's Firebase project):

1. Create a Firebase project, add the Android app (`google-services.json`) and the iPhone app (`GoogleService-Info.plist`), and upload the Apple APNs key in Firebase > Project settings > Cloud Messaging.
2. Create a service account with the Firebase Cloud Messaging role and set on the server: `COD_FCM_PROJECT_ID`, `COD_FCM_CLIENT_EMAIL`, `COD_FCM_PRIVATE_KEY` (the key with `\n` for new lines).
3. In Unity, install the Firebase Unity SDK (Messaging only), put the two config files in `Assets/`, and add `COD_FIREBASE_MESSAGING` to Player > Scripting Define Symbols for Android and iOS. On iOS turn on Push Notifications and Background Modes > Remote notifications.

**Run the web shop locally:**

```bash
cd Code/web && COD_NAKAMA_URL=http://127.0.0.1:7350 COD_HTTP_KEY=defaulthttpkey \
  COD_WEB_TOPUP_SECRET=local-dev-web-secret COD_PAYMENT_PROVIDER=test COD_WEB_TEST_PAYMENTS=true node server.mjs
```

Open http://127.0.0.1:8080, and open web top-up in the GM console first (it is off by default). The `test` provider is a fake payment page for local use only. A real provider (Midtrans, Xendit, Stripe or another) is a new file in `web/providers/` that follows `providers/README.md`; prices in IDR go in `COD_WEB_PRICES`.

Unity checks to run on a Mac: EditMode and PlayMode as before, then by hand: Shop > Gems shows the Top-up ID and Add; the Settings notice line; Hang Tuah's face in Malaysia's dialogue and Nation select. Pushes on a real phone need step 3 above.

### Five expansion features: water, last 8 items, Blitz, Throne Room, heroes and Nations (2026-12-14)

Server code was written first; this pass tested it on a local Nakama 3.37 in Docker, fixed two tests and added the Unity client. The client C# was only compiled against stub Unity types in the cloud: **no Unity Editor, PlayMode or device run yet.**

| Feature | Server | Client | Test |
|---|---|---|---|
| Bridges and sea routes | `map_water.ts`: 4 bridges (guard 10,000, sabotage once per 4 h, broken 6 h, repair 5,000 Timber + 3,000 Stone), 4 harbours a Guild holds 8 h (guard 15,000), sea lanes 3× faster. `sea: true` on `march_preview`, `march_dispatch`, `pvp_dispatch`; previews return land and sea times. | Field > **Sea** tab (strike, sabotage, repair, take harbour); map draws `overlays.tactics.water`; "By land / By sea" in the march panel and the attack panel | `test_package_42c_water.mjs` |
| Last 8 catalog items | `items_final.ts`: Bounty Warrant, Chameleon Banner, Tailor Token, Forge Voucher, Festival Lantern, Triumph Fireworks, Pardon Decree (lifts a Royal Mark), Siege Engineer's Kit | pickers from the Bag (`KingdomScreen.Expansion.cs`), Field > **Bounty** tab, Royal Court marks for the King, bounty tag on castles | `test_package_45g_items.mjs` |
| Blitz Kingdoms | `blitz.ts`: 7-day seasons at 5× speed, Castle 5 to enter, a separate Blitz account, rewards claimed by the main castle | Adventure > **Blitz** tab, `GameFlow.Blitz.cs` enters with the short Blitz session (never saved), a top banner leads home, and a call after the season ends signs back in to the main castle | `test_package_44b_blitz.mjs` |
| Living Throne Room | `throne_room.ts`: show 5 heroes and 3 relics; visitors pay respect (500 Gold to the host, 10 a day) | Adventure > **Throne** tab: your room, arrange, Guildmates' rooms | covered in `test_package_44b_blitz.mjs` |
| 25 + 40 heroes, 4 Nations | `heroes_waves.ts`; Thailand, Vietnam, Turkey and Britain, closed until the GM opens them | colours, crests (chedi, drum, crescent, Excalibur), castle names, advisors, Indonesian texts; Nation select scrolls when a row is too wide and opens a Nation once it has a free starter | full suite |

Unity checks still to run on a Mac: EditMode (`UiKitThemeTests` and the rest), PlayMode (`FirstPlayableFlowTests`, `KingdomMapFlowTests`, online tests with the local server), then by hand the Sea, Bounty, Throne and Blitz tabs, the item pickers, the sea toggle and the Nation select scroll.

### Weekly Throne War, quick Guild chat and balance (2026-12-12)

- **Throne War** repeats weekly and the GM can set the event calendar (`throne.ts`, `liveops.ts`).
- **Guild chat** opens from the campaign map and from battle, which pauses (`GameFlow.Chat.cs`, `ChatSeen.cs`).
- **Balance** was changed with the owner's approval. `balance_proposal.md` lists each old and new number. Code: `city.ts`
  `cityCost`, `timers.ts` `constructionBase` and `trainingBase`, `progression.ts` `researchSeconds`, `vip.ts`
  `VIP_THRESHOLDS`, `daily.ts` chests, `hunt.ts` `MONSTER_POWER` and `MONSTER_GOLD`, `pve.ts` `trialEnemyPower`.
- **Side effect:** KvK preparation points come from base timer seconds, so training now earns them faster. The daily
  cap (3,000) is unchanged.
- **Tests:** use `randTag()` for Guild tags and `assertPlusIncome()` for balances that grow while a test runs
  (`e2e_lib.mjs`).
- **Page sizes:** `UI/PhonePage.cs` brings a page of rows to §22.2 (24 px text, 96 px buttons) in the frame it is built:
  it spaces the rows again, keeps the bottom buttons and the tabs in view, and scrolls what does not fit. Add a page's
  name to `PhonePages` in `KingdomScreen.cs`, and to `CardPages` if its rows are cards. City building panels are scaled
  as a whole (`CityPanelScale`).
- **Indonesian:** page texts are in `UI/LocId.cs`; server messages, quests and patterns with `{0}` are in `UI/LocServer.cs`.
  `UI/LocCompose.cs` translates a sentence piece by piece. Wrap text written by players in `Loc.Raw(...)` so it is never translated.
  `Loc.T` also matches a label in bold tags or with a count, "Daily (3)".
- **Unity tests:** use `RandTag()` for Guild tags; Guilds stay on the dev server between runs.
- **Lists on the server:** use `newestRecords` / `countRecords` (`ops.ts`) and filter in SQL. `nk.storageList` returns the oldest
  first, so a page limit hides every new record. In SQL select `value::text AS value`: plain JSONB arrives as bytes and is very slow to read.
- **Kingdom `rev`:** goes up with every save (`bumpRev`, call it before any new write of a kingdom). The client's `TakeState`
  drops an answer with a lower `rev`.
- **Sign-up:** when a new player's 300 probe spots are all taken, the next Kingdom opens. Only moves and merges scan the whole ring.
- **Retries:** `CallWithRetryAsync` is the only place that repeats a request (lost connection, or a server message listed in `Clashes`: two changes met and nothing was saved).
  The Nakama SDK's own retries are off, because the server's refusals are HTTP 500 and the SDK repeated each one 4 times.
