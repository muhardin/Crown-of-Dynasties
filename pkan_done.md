# Crown of Dynasties — Built Feature Checklist

## Latest status: 13 December 2026

This section is newer than the rest of the file. Where they differ, this section is right.

**Tests:** all 44 server suites ([logs](Evidence/v1-finish-2026-12-12/server-rev)), all 40 Play Mode tests
([results](Evidence/v1-finish-2026-12-12/playmode-all-12.xml)) and all 38 Edit Mode tests
([results](Evidence/v1-finish-2026-12-12/editmode-10.xml)) passed in one run on 13 December 2026, on a Mac, with the phone
notifications included. Nothing has been tested on a real phone.

Finished and tested:

- [x] Weekly Throne War and a GM-set event calendar
- [x] Guild chat on the campaign map and in battle
- [x] New Campaign map and Guild tab layouts
- [x] Balance changes approved by the owner: building, research, VIP, free Gems, monsters, training and Trial of Ages
  ([numbers](balance_proposal.md))
- [x] Readable text and finger-sized buttons on the Kingdom pages (design section 22.2), checked in test pictures
- [x] A refused action ("Already claimed") now shows its message at once. Before, the game sent the request five times
- [x] Indonesian draft for about 335 more fixed texts (`UI/LocId.cs`)
- [x] Indonesian draft for about 1,100 more texts: server messages, quests, goals and sentences with numbers or names
  (`UI/LocServer.cs`, `UI/LocCompose.cs`). Chat, notices and mail stay as written. Some place and item names are still English
- [x] When two players change the same thing at once, the game now tries again by itself for every such server message
- [x] Problems that only show with many players, found when the test server passed 1,000 Guilds and 4,000 castles:
  the Guild list took 15 seconds and failed (now 0.2 s), 30 players joining at once could fail when a Kingdom was
  almost full (now 1.3 s, and the next Kingdom opens by itself), and the admin log, fraud alerts, tickets and
  reports hid new entries after a fixed number
- [x] The Kingdom list shows every Kingdom, in pages. Before, only the first four could be chosen for a Border Charter move
- [x] An old server answer that arrives late no longer puts back an old goal or old resource numbers
- [x] Android test APK built on 13 December 2026: `Code/client/Builds/Android/CrownOfDynasties-phone-test-2026-12-13.apk`
  (104 MB, Android 8+). It installed on the emulator, but the emulator program crashed when the game opened, so nobody
  has seen this APK running yet
- [x] Phone notifications for finished buildings, research, training, healing, marches and ending protection, with quiet hours.
  APK: `Code/client/Builds/Android/CrownOfDynasties-phone-test-2026-12-13-notifications.apk`. Not seen on a real phone yet.
  Attack, Guild and event messages need a push service
- [x] Online server package with HTTPS, backups and a tested restore ([steps](Code/server/production/README.md)). Tried on this Mac only
- [x] Closed a cheat: a new player could give themselves any amount of Gems through Nakama's own storage call
- [x] Gameplay of packages 16 and 20-23: five nations, 25 heroes, 18 buildings to level 25, four research branches,
  Campaign Chapters 1 and 2. Their final art and voices are still open

Still open, can be done on this computer:

- [ ] Final check of gathering, hero costs and player battles (needs data from testers)

Still open, needs the owner or other people:

- [ ] Real phone test: the owner reported on 13 December 2026 that the game runs; notification, speed and phone model not confirmed
- [ ] Rent the online server and a domain name
- [ ] Final art, characters, animation and voices
- [ ] Translations checked by native speakers
- [ ] Real payments and store accounts
- [ ] Soft launch

## Earlier review: 10 December 2026

Reviewed 10 December 2026 against [plan.md](plan.md), the current client/server source and saved test evidence.

**Status:** 14 implemented packages with local evidence, 24 partial packages, and 10 packages without verified playable completion. A checked item means the implemented scope is playable locally and has relevant test evidence. Phone testing, production release and package-specific gaps are called out separately.

## Verification evidence

- [Unity Play Mode finishing run](Evidence/milestone-c-editor/playmode-finishing.xml) recorded 14 passes and zero failures, including both starter nations, gathering, Monster Hunt, Forge, inventory, recovery, planner, timers, Guilds, Dark Citadel, PvP, Guild Board, moderation and Throne War.
- [Unity Edit Mode finishing run](Evidence/milestone-c-editor/editmode-finishing.xml) recorded 20 passes and zero failures.
- [Milestone A server results](Evidence/milestone-c-editor/server-test_milestone_a.log), [shared-map results](Evidence/milestone-c-editor/server-test_milestone_b.log), [PvP results](Evidence/milestone-c-editor/server-finishing-pvp.log), [Throne War results](Evidence/milestone-c-editor/server-test_milestone_c_throne.log) and [background settlement results](Evidence/milestone-c-editor/server-finishing-settler.log) document server-side checks.
- The [Android intro QA APK](Code/client/Builds/Android/CrownOfDynasties-intro-qa.apk) built and installed. The emulator failed graphics initialization, so the APK is build evidence and the physical-phone check is open.
- [Code implementation notes](Code/README.md#milestone-c-status) describe the current Guild, rally, PvP and Event Hub flows. The earlier package audit used saved evidence.

## First-time player experience update

Verification on 10 December 2026 used Unity 6000.6.12f1 on macOS with Metal and local Nakama 3.37.0.

- [Full Unity Play Mode suite](Evidence/first-time-player/playmode.xml) passed all 15 tests, including both nation paths with the 3D render probe and the shared Kingdom regressions.
- [Onboarding Play Mode](Evidence/first-time-player/onboarding-playmode.xml) passed both fresh-account flows, including intro skip, deployment, pointer aim, cooldown feedback, siege and Chapter 1 defeat and retry, rebuilding, and resuming after closing during training.
- [Edit Mode](Evidence/first-time-player/editmode.xml) passed 24 tests. [Milestone A server acceptance](Evidence/first-time-player/server-milestone-a.log) passed all 17 checks, including reward replay, exact rebuild and training costs, delivery after reconnect, and first-clear and bonus replay rewards.
- The 640 × 480 Unity capture and render probe verified that each starter renders over the selected position. Screenshots show [Indonesia’s siege](Evidence/first-time-player/indonesia-siege-wave-3.png), [Malaysia’s siege](Evidence/first-time-player/malaysia-siege-wave-3.png), and [The Palapa Oath deployment](Evidence/first-time-player/palapa-oath-deployment.png).
- ADB listed no connected Android device. Touch-target size, animation readability at native phone scale, and frame time during busy waves still need an on-device check.

- The opening now pairs each nation’s fortress art with a short, skippable line from its starter hero. Siege deployment highlights a recommended position, accepts another valid position, and guides players to Start Battle. The Ultimate hint follows the actual charge state.
- Dynasty Siege and both Chapter 1 battles use the full-screen battle HUD. The Palapa Oath marks the Royal Courier separately from the allied guard. Defense of Melaka uses its existing harbor gate objective. The Heritage Dossier condition appears in the mission panel.
- Siege victory leads to the matching castle skin and the existing repair sequence. The 150 Timber reward covers Castle and Wall (50), Farm (25), Lumber Mill (25), and Barracks (50). The 100 Food reward covers the first training order. Server objectives and queue timestamps resume completed milestones.
- Battle actors use original procedural 3D stand-ins with animated poses, formations, contact shadows, and distinct hero and boss silhouettes. The current character geometry is temporary. Final rigged characters, authored animation clips, and touch-size and performance checks on a physical Android phone are outstanding.

## Android first-playable and Guild rally follow-up

- [Android development APK](Code/client/Builds/Android/CrownOfDynasties-first-playable-dev.apk) built successfully with Unity 6000.6.12f1. The 86 MiB ARM64 package has a verified APK signature, requires Android API 26+, and is labeled Crown of Dynasties Intro QA. ADB found no connected Android device. Install, boot, touch, and busy-wave performance on a physical phone remain unverified.
- After equipping the Bronze Bracer, the objective opens the Guild directory, guides the player to reserve troops for a Dark Citadel rally, and takes them to Guild Mail to review the result. A cancelled rally returns the player to the participation step. Rally completion is recorded on the server and survives reconnect.
- Siege and Campaign now use clearer deployment rings, an outlined Ultimate preview, a distinct courier marker with numeric health, and the intro’s engraved frame on results.
- The starter heroes, Gate Guards, rebels, and Warlord use revised original low-poly geometry. The meshes and animations are procedural. Final authored character assets and physical-phone readability and frame-rate checks remain open.
- [Unity Play Mode](Evidence/android-first-playable/playmode.xml) passed all 6 selected tests, including both starter routes, combat projection, the Forge-to-Guild entry point, and the Dark Citadel flow. See the [Siege](Evidence/android-first-playable/siege-wave-3.png) and [Chapter 1](Evidence/android-first-playable/palapa-oath-deployment.png) captures.
- The [Guild onboarding run](Evidence/android-first-playable/guild-onboarding.log) passed through Guild creation, cancellation, reconnect, return, and reading the result. The [Citadel regression suite](Evidence/android-first-playable/citadel-regression.log) passed troop and reward settlement checks.

## Package checklist

### First playable

- [ ] **01. Opening and onboarding** · Partial. Branded startup splash and three illustrated story scenes with original score, mute, and skip. Indonesia and Malaysia selection and guided objectives through the first Guild rally result are implemented. The physical-phone gate remains open.
- [ ] **02. Starter heroes** · Partial. Pattimura and Parameswara have distinct aimed Ultimates and starter/full-gear concept sheets. The trial Legendary is implemented behind a disabled flag.
- [x] **03. Dynasty Siege** · Built and locally tested. Playable fortress defense with hero positions, enemy waves, Warlord, gate HP, retry and one-time resources. The server validates results; it does not re-simulate the opening fight.
- [x] **04. Castle rebuilding** · Built and locally tested. Ordered Castle and Wall repairs, Farm, Lumber Mill and Barracks use the guaranteed Siege Timber reward.
- [x] **05. Troop training** · Built and locally tested. First Barracks batch delivers 10 of each core troop type once, including after reopening. Counter practice uses loaned troops.
- [x] **06. Campaign Chapter 1** · Built and locally tested. The Palapa Oath and Defense of Melaka have dialogue, objectives, hero combat, first-clear EXP and Timber, replay and the Heritage Dossier.
- [x] **07. Account and save** · Built and locally tested. Device sign-in and server-saved progression, queue state, request replay and reward handling are in the first playable. Account recovery is tracked separately in 27.

### Shared Kingdom and multiplayer

- [x] **08. Three-ring Kingdom** · Built and locally tested. Shared three-ring map with passes and Wonder, pan/zoom, radar, coordinates, bookmarks, Guild pins, illustrated Frontier art and march overlays. Client map updates use polling.
- [x] **09. Marches and gathering** · Built and locally tested. Troop picker, march previews, tile contention, carrying capacity, gather/depletion/return and recall are implemented.
- [ ] **10. Monster Hunt and Forge** · Partial. Monster Hunt, guaranteed first Forge Token, Bronze Bracer recipe, wounds, loot, equip and reconnect coverage are built. Equipped gear is indicated on the HUD and roster; a bracer on the hero model still needs verification.
- [x] **11. Inventory** · Built and locally tested. Bag, material and gear inventory, packs, shields, speedups and recall, including failed-use feedback and server retry safeguards.
- [x] **12. Guilds** · Built and locally tested. Guild directory, join/leave, roles, chat, reporting and moderation, Help, pins, donations and activity are implemented.
- [x] **13. Dark Citadel** · Built and locally tested. Dark Citadel selection, timed rally, troop reservation, cancellation, settlement, Hospital recovery, mail and rewards. Background settlement covers departures and returns.
- [x] **14. PvP scouting and defense** · Built and locally tested. Castle scouting, attack, reinforcement, shields, Anti-Scout, repeat-attack rules, Watchtower, Embassy and reports. Watchtower and Embassy upgrades are wired into City/Defense.
- [x] **15. Recovery and reports** · Built and locally tested. Troop state, Hospital, overflow, protection, mail and viewer-limited reports. Recovery and reward retry checks are recorded.
- [ ] **16. First Throne War** · Partial. First local Throne War and Event Hub built and tested from registration through scoring, returns and rewards. The winner's Wonder is renamed and recoloured; the weekly schedule was added on 12 December 2026; a unique building model per nation remains open. Current tie rule uses the holder at close, or a draw if vacant.
- [ ] **17. Battle Planner** · Built and locally tested; phone pass open. Monster Hunts, castle attacks and Citadel rallies have planner views. They apply presets, flag troops that are not at home, and flag missing, old or Anti-Scout-hidden scout intel and protected targets. A castle attack's planned power and defense matched the fight. Attacks are explained from their recorded factors and can be replayed with another mix (`test_package_35_37_17.mjs`, PlayMode `Arena_PvpPlanner_AntiCheat`).
- [x] **18. Guild Operations Board** · Built and locally tested. Guild rules, notices, pinned rallies, timed operations, RSVPs, contributions, permissions and cancellation consistency are implemented.
- [x] **19. Timer breakdown** · Built and locally tested. Construction, research, training and healing queue breakdowns, reductions, speedups and Guild Help are implemented and tested in the editor. Research gameplay expansion is tracked in 22.

### Public v1.0

- [ ] **20. Nations and heroes** · Gameplay built and locally tested; final art, voices and phone pass open. Five nations, 25 heroes, hero levels, stars and the Tavern (`test_package_20_heroes.mjs`, PlayMode `Heroes_RosterPageAndTavern`).
- [ ] **21. City progression** · Built and locally tested; phone pass open. 18 buildings with unlocks and upgrades up to level 25 (`test_package_21_city.mjs`, PlayMode `City_BuildingPanelsMatchDesign`). Nobody has played from level 1 to 25 in normal time.
- [ ] **22. Research and combat progression** · Built and locally tested; phone pass open. Four research branches, talents, troop tiers and gear (`test_package_22_progression.mjs`, PlayMode `Progression_ResearchTalentsTroopsGear`).
- [ ] **23. Campaign and daily play** · Built and locally tested; phone pass open. Campaign Chapters 1 and 2, daily quests and chests, achievements, weekly events and hero lore (`test_package_23_daily.mjs`, PlayMode `DailyPlay_QuestsCampaignLore`).
- [ ] **24. Guild progression** · Built, awaiting phone check (11 Dec 2026). Guild levels 1–10 from Help, donations and Citadel wins; R1–R3 ranks with permissions; emblem editor with level-locked symbols; Guild Gifts; weekly Guild Fest with three claim tiers; Citadel levels 4–5 unlock after clearing the level below; rally size grows with Guild level; United Dynasty (+10% power with 3+ nations) is built but off until three nations are playable. Server test `test_package_24_guild_progress.mjs` passes 8/8. Client: Guild Progress tab and locked Citadels.
- [ ] **25. Kingdom objectives** · Partial (11 Dec 2026). Kingdom Chronicle (first Guild, Citadel firsts, Castle 10/15/20/25 firsts, every Throne War), Throne War Hall of Fame, and Might, Castle, Guild level and Throne wins leaderboards are built. The Kingdom Monument opens them; the Event Hub has Rankings. Server test `test_package_25_chronicle.mjs` passes 5/5. Outer Sanctums, royal titles and blessings are deliberately deferred until the first Throne War format is reviewed.
- [ ] **26. Economy and shop** · Partial (11 Dec 2026). Cosmetic shop (castle and hero skins, march trails, banners) with Gems and store purchases; receipts validated on the server (Google/Apple through Nakama, signed test receipts on dev servers); restore, equip, refunds that take back Gems or record a Gem debt, receipt-reuse fraud log; a Gem ledger that reconciles; fair-play report; paid power (Battle Pass, VIP, hero packs, convenience) stays closed until a GM approves the economy review. Server test `test_package_26_economy.mjs` passes 8/8. Not done: real Google Play / App Store products and credentials.
- [ ] **27. Mobile experience** · Partial. Android development APK built and installed on an emulator. The emulator failed graphics initialization, so no physical-phone pass is recorded. EN/ID client labels exist; EN/ID release QA, server message translation, iOS, account recovery and performance signoff remain open.
- [ ] **28. Operations** · Partial (11 Dec 2026). GM tools with an audit log (player lookup, battle and economy logs, grants with a reason, refunds, economy review, live-event publish and rollback), crash/error/frame-rate telemetry from the client, support tickets in Settings with GM replies by mail, server-scheduled live events, and a health check. Drills in `ops_drills.mjs` pass on the local server: 60 players / 660 calls with 0 errors (p95 318 ms), reconnect replay, and a Postgres backup and restore. Server test `test_package_28_ops.mjs` passes 5/5. Not done: production hosting, alerting and a load test at launch scale.

### Competitive additions

- [ ] **29. Scalable Dynasty Siege minigame** · Partial. Daily and Endless Siege, the leaderboard, remote variants with rollback are built on the local server (`test_package_29_siege_modes`, 2026-12-10). Phone QA, weekly variant cadence and ad-creative capture remain open.
- [ ] **30. 3-minute short-session loop** · Partial. Quick Play picks a no-timer action (Daily Siege, Quest rewards, an affordable upgrade or Endless) and passes on the local server and in the editor (2026-12-10). A timed returning-player test on a phone remains open.
- [ ] **31. Share / viral layer** · Built and locally tested except clips; phone pass open. Share cards for banner draws, castle attacks, Arena matches and the Siege, after consent, name only the player's castle and hand off to WhatsApp (link), TikTok (share sheet) and Discord (copy). Referral codes: one per new account within 7 days, never your own; both sides are paid once at Castle 5, at most 10 per referrer; farming raises an anti-cheat alert. The 15-second siege clip is not made (`test_package_47_33_34_31.mjs`, PlayMode `GuildShop_Banner_Offers_Share`).
- [ ] **32. Live-ops engine** · Partial. Seasons, the 30-tier Battle Pass, GM remote config, the `shop_ladder_order` A/B test and the economy dashboard are built (`test_package_20_26_32`, 2026-12-11). A full live event cycle and production rollout remain open.
- [ ] **33. Hero banner / gacha** · Built and locally tested; closed until economy approval; phone pass open. A 14-day featured-Legendary banner with published odds, a visible pity counter and a guaranteed Legendary at draw 80, draws saved on the account, retried draws not redrawn. The featured hero can also be earned through Guild Shop shards (`test_package_47_33_34_31.mjs`, PlayMode `GuildShop_Banner_Offers_Share`).
- [ ] **34. Monetization ladder** · Built and locally tested on the test store; store SKUs and economy approval open; phone pass open. Ladder: first-purchase pack (only before any purchase), monthly card with a once-a-day claim and renew window, Battle Pass, hero pack. Eligibility and prices are shown, refunds end the card, restore skips refunded purchases, and fair-play checks hold (`test_package_47_33_34_31.mjs`, PlayMode `GuildShop_Banner_Offers_Share`).
- [ ] **35. Quick competitive PvP** · Built and locally tested; phone pass open. 5v5 Hero Arena, fought on the server against stored defense teams, with five tickets a day. Matchmaking is by rating and never pairs Guildmates; a sparring team stands in when no player is near. A match left after the 5-minute disconnect window is fought automatically, and ties are decided by health share. Rewards are granted once, even on a retried request. Troops are never used, and tests check they are unchanged (`test_package_35_37_17.mjs`, PlayMode `Arena_PvpPlanner_AntiCheat`).
- [ ] **36. SEA localization depth** · Partial. Draft ID labels plus 65 core MS, VI, TH and Filipino labels with English fallback (2026-12-11). Native review, phone glyph/truncation QA, server messages and support materials remain open.
- [ ] **37. Anti-cheat and fraud** · Built and locally tested; false-positive measurement on real players open. Map, PvP, Arena, purchase, chat and donation calls are rate-limited. Seven detectors raise alerts: machine-regular timing, round-the-clock play, repeated limit hits, resources fed from an undefended castle, purchase velocity, repeated refunds and a reused store receipt. Detection runs in shadow mode: only a GM decision warns or restricts a player. The player is mailed, sees their standing in Settings → Support and can appeal once. GMs review in Moderation → Anti-cheat, and false-positive rates are measured per detector. Every decision is audited (`test_package_35_37_17.mjs`, PlayMode `Arena_PvpPlanner_AntiCheat`).
- [ ] **38. Low-end performance budget** · Partial. One 71 MB Android development APK was produced. Low-RAM tier, download-on-demand and sustained 30 FPS on a selected phone remain unverified.

### Post-launch and expansion

- [ ] **39. Weekly Fortress War and two-Kingdom KvK** · Built and locally tested; phone pass open. Weekly Fortress War (Guild registration, five forts, per-minute and capture scoring) and KvK (matching by Might with at least 2 active players, preparation points from timers, battle, anti-point-trading, auto-return, 85% revival, rewards claimed once). Kingdoms are a player field on one server (`test_package_39_front.mjs`, PlayMode `RoyalCourt_WarFront_GuildSocial`).
- [ ] **40. Larger war modes** · Built and locally tested as GM-started pilots; phone pass open. Tri-Realm, Grand Emperor, Guild War Arena, Nations Cup, Naval Armada, Equalized Championship, Blood Moon and Imperial Invasion on the package 39 engine, with ties, GM abort (all troops home, no rewards), reconnect and reward settlement checked (`test_package_40_war_modes.mjs`). No schedule yet.
- [ ] **41. Guild and hero social systems** · Built and locally tested; phone pass open. Guild Fortress, Alliance Tech, phrasebook chat translation (EN/ID/MS), rally auto-join, hero lending, mentorship and seven hero bonds, each with permissions and state changes checked (`test_package_41_social.mjs`, Guild → Social).
- [ ] **42. Advanced map tactics** · Partial. Weather regions and the Weather Horn, fog, high ground, Guild outposts on passes, a world boss, lured monsters and trade caravans pass on the local server (`test_package_42_tactics`, 2026-12-11). The world map draws weather, outposts, lures, the boss and Guild flares with placeholder shapes (2026-12-12). Royal Highways, Buff Shrines and Neutral Tribes pass on the local server (`test_package_42b_world`, 2026-12-12). Bridges, aquatic routes and final map art remain open.
- [ ] **43. PvE and collection** · Partial. Guardian Beasts, Trial of Ages, Hall of Relics and Ancient Ruins, Royal Decrees and Nation festivals pass on the local server and in the editor (`test_package_43_pve`, PlayMode `Adventure_TabsBeastTrialBoss`, 2026-12-11). Living Throne Room and phone QA remain open.
- [ ] **44. Progression and world expansion** · Partial. Castle 26–30 and T5, Awakening, capture and ransom, replays, returning-player gifts and the Gazette pass on the local server behind GM switches (`test_package_44_expansion`, 2026-12-11). Client screens for awakening, ransom and replays are in the Field panel (2026-12-12). Blitz Kingdoms and the 90-hero roster remain open.
- [ ] **45. Items and commerce** · Partial. 32 of the 40 catalog items are live (`test_package_45_items` and 45b–45f, 2026-12-12); web top-up and creator codes are built behind GM switches. The other 8 items, a web shop and a payment provider remain open.
- [ ] **46. Platform and Kingdom health** · Partial. Kingdom overflow, the Border Charter, GM merges with rollback, account links and Steam sign-in code pass on the local server and in the editor (2026-12-11). A real Steam build, PC cross-play and staging load tests remain open.
- [ ] **47. Guild Credits and Guild Shop** · Built and locally tested; phone pass open. Credits for Help, donations, rally joins and Citadel wins, paid once per contribution and capped at 200 a day; a shop with weekly limits, balance and history; redemptions charged once on retry (`test_package_47_33_34_31.mjs`, PlayMode `GuildShop_Banner_Offers_Share`).
- [ ] **48. Royal appointment schedule** · Built and locally tested; phone pass open. Four one-hour posts booked up to 72 hours ahead in each player's time zone, overlapping bookings refused, the King or a Steward appoints, bonuses end on time, and a new reign clears unstarted appointments (`test_package_48_royal.mjs`, Event Hub → Royal Court).

## Opening and Chapter 1 audio

- [x] Original music loops for the Indonesia and Malaysia castles, deployment, The Burning Frontier, and campaign combat. The castle arrangements share a motif. Battle music rises when the player starts combat.
- [x] Cues for wave starts, gate damage, combat impacts, the boss entrance, Ultimate readiness and casts, and the victory and defeat results.
- [x] Pattimura and Parameswara deployment, siege start, courier escort and Ultimate lines with captions. Music ducks during spoken lines. The temporary English audio was generated with the Carnegie Mellon Flite 2.2 `rms` and `awb` voices. The game includes the rendered clips. The synthesizer is a production tool outside the Unity project.
- [x] Independent Music, Effects and Voices settings persisted locally. Available from the welcome menu, castle onboarding toolbar, and battle screen. The cinematic also keeps its sound toggle.
- [ ] Final voice acting and listening checks on a physical Android device. ADB found no connected device during this pass.

## Castle UI milestone

- The first repair sequence and first Barracks order now take place on the nation’s illustrated castle screen. Building markers expose the available action, and the lower panel shows the current task, cost and training status.
- Shared Kingdom panels now use consistent title and close treatments. The navigation labels fit their buttons, and Shop opens a dedicated availability panel. [Kingdom Play Mode check](Evidence/castle-ui/kingdom-ui.xml) covered city badges, the World Map toggle and the Shop panel.
- [Both nation Play Mode flows](Evidence/castle-ui/onboarding.xml) passed from siege through Chapter 1, including using the repair markers, starting training from the Barracks marker, and reopening during training. The onboarding captures are 640 × 480 editor renders. Separate 16:9 and 20:9 onboarding captures remain open.
- Full design-board layouts for Campaign and Guild are still open. Military Academy, Guild Technology, the two storefronts, the Festival and the full Guild Raid and Guild War flows remain separate milestones.

## Heroes, Bag and City screens

- Heroes now opens a scrollable collection with class tabs, search, level/name sorting, owned and locked states, and a selected hero panel. The panel shows live level, stars, EXP, base stats and Ultimate name. It opens the existing lore page and uses the server’s existing gold-based level-up action. Pattimura and Parameswara use the game’s portrait artwork.
- Bag shares the collection layout with category filters, search, quantity/name sorting and a selected item panel. It uses live quantities and the existing use, bulk use, march selection and equip flows. Item capacity, shards, chest-specific actions, promotion and gear upgrades require supported game data and actions.
- City keeps both nation paintings and adds Overview, Construct, Production, Military, City Events and Queues entry points. Academy, Summoning Altar and Tavern remain outside the implemented city navigation.
- [Unity Play Mode](Evidence/collection-ui/playmode.xml) covered Heroes and lore, Bag search and bulk use, and City badges, construction navigation and Shop availability. Captures include 16:9 and 20:9. Physical-device checks remain open.

- Bag now uses a dedicated navy background, its own live resource bar and gold active navigation, and illustrated supply packs and speedups. [Inventory Play Mode](Evidence/bag-ui/playmode.xml) passed with [16:9](Evidence/bag-ui/bag-16x9.png) and [20:9](Evidence/bag-ui/bag-20x9.png) editor captures.

## World and City skin

- City uses a continuous navy header and leaves its building markers clear of World shortcuts. World uses compact navy shortcuts and a circular minimap. Before Chapter 1 is cleared, the City opens directly and the World button offers a Campaign link.
- [Unity Play Mode](Evidence/world-city-skin/playmode.xml) passed the Chapter 1 gate, City HUD badges, construction entry, Shop availability, and return to the World map. World and Malaysia City were reviewed in 16:9 and 20:9 editor renders. The painted terrain, map props, and some icons still differ from the design boards.

## Gameplay improvements (2026-12-14, server tested; Unity not yet run)

- Terrain changes Infantry, Ranged and Cavalry power in fights; the hunt preview and the Field panel's Tactics tab show it.
- Naval Armada forts show their own sailing time and route from the harbours.
- The trial Legendary fights in the opening siege, with a hero switch button on the battle screen.
- The server replays every Dynasty Siege record before it pays a reward.
- Balance pass on beasts, Trial of Ages, world boss, shrines, tribes and Blitz items: see [balance_proposal.md](balance_proposal.md) Part 3.
- Siege wins from older game versions: refused by default; a GM can allow them for up to 30 days during an update.
- The trial Legendary's share is set per Nation, so all 9 Nations pass the opening siege balance rules.
- Phone pushes for attacks, scouts, Guild rallies, Guild mail and the daily event reset, with quiet hours. Needs a Firebase project to send for real.
- Web shop page for Gems top-up with a Top-up ID. Needs a payment provider to take real money.
- Asset check: no broken references; the missing art and audio are listed in [Code/asset_audit.md](Code/asset_audit.md). Hang Tuah's portrait is now used.
- Weather forecast for the next 24 hours, at your castle or any point on the map.
- Gold Rush meteor every 4 hours: strike it, hold it, earn Gold a minute; the last holder gets a bonus.
- Wandering Merchant every 6 hours with 4 offers for Gold.
- Ambush Camps: hide troops in a forest near your castle and strike attacks on their way in, harder at night.
- Day and night on the map (Western Indonesia Time).
- Castle banners such as Recruiting! or Ready for war, shown over your castle on the map.
- Turn a march: a march on its way can change course once to another free tile nearby.
- Champion Duel: send your lead hero ahead to duel the defender's; the winner's side gains 10%.
- War Heat-Map: red areas on the map and a Front tab show where the fighting was in the last day.
- Gather Orders: tap Repeat and a gathering march goes out again when it gets home, up to 5 times, even while you are away.
- Battlefield Gem Mines: where the fighting is heaviest a Gem Mine opens for 6 hours; hold it to earn Gems.
- Nemesis and Vengeance: a lord who attacks you twice in 3 days becomes your Nemesis; striking back gains 15%.
- Outer Sanctums: four Sanctums around the Wonder give a Guild extra Throne War points while it holds them.
- King's Heritage Blessing: while a King reigns, the whole Kingdom gets a bonus from the King's nation (GM switch).
- Royal Reward Chests: the King gives 5 chests of resources and Gems to lords who fought in the war.
- Spirit of Resistance: when your castle falls, your home defense is 15% stronger for a day (GM switch).
- Kingdom Relics: win a KvK to take the other Kingdom's Relic for 14 days; each Relic gives +5% Gold and gathering.
- KvK Hall of Fame: win streaks of every Kingdom.
- Kings' Council: the Kings talk privately and sign 4-hour Non-Aggression Pacts, with 30 minutes' warning before one is broken.
- Underdog Resistance: a Kingdom struck by both rivals at once in a Tri-Realm War defends 25% stronger.
- Guild territory on the map: Guild borders in nation colours, and +5% defense inside your own Guild's land (GM switch).
- Border timelapse: watch the Guild borders move over the last 10 days in the Chronicle.
- Smoking castles, shield timers and the King's statue on the map.
- Heroes and nation flags on every march.
- Live battles: crossed swords on the map; tap to watch both sides' health drain.
- Kingdom Biomes: Archipelago, Highland and Frontier Kingdoms with their own weather and march speeds (GM switch).
- Tribe warbands: hire a tribe your scouts found to join your next attack (GM switch).
- Tribes take sides in a Tri-Realm War: Kingdoms bid Gold for +10% on fort strikes, and the Kingdom in last place counts its bids twice.
- Behemoth Lairs: a Guild of 10 hunters tames the Leviathan or the Volcanic Garuda for Gold and Gems (GM switch).
- Summon a tamed Behemoth once in a Throne War: 600 war points, or burn 30% of the throne holder's garrison.
- War Report Cards after every war-front event, ready to copy and share.
- Rally Break: in a Tri-Realm or Grand Emperor War, repelling a strong attack takes 10% of the attacker's points.
- Truce badges and the betrayal countdown in the war front.
- The Golden Tri-Realm Trophy in the winning Kingdom's capital for 30 days.
- The Supreme Emperor: 30 days with a crown castle and +5% gathering and training for all three Kingdoms.
- The Grand Emperor's 90-day reign: Global Royal Titles, Gift Chests, one Global Festival and the Hall of Emperors.
- KvK themed preparation days: timers of the day's theme score double.
- The KvK War Buff: the preparation winner strikes forts with +10%.
- Unity Lock: no castle attacks inside your own Kingdom during the KvK battle.
- Cross-Realm Teleport with a crimson [K#] nameplate and half-time marches to the forts.
- No KvK capture points for castles under level 10, 14-day MVP titles with Gems, and matchmaking by Might bracket.

## Release gates still open

- Complete a first-time player run on a physical Android or iOS device and capture timing, readability and performance evidence.
- Run the limited multiplayer soft launch with production-ready localization and operations. The local two-account and Guild tests provide the starting evidence.
- Sign off mobile v1.0 and later features individually against the acceptance checks in [plan.md](plan.md).
