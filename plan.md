# Crown of Dynasties — Master Build and Release Plan

## 1. Scope and current baseline

**Status, 12 December 2026:** see the top of [pkan_done.md](pkan_done.md). The v1.0 gameplay is built and tested on a Mac. Phone test, final art and voices, checked translations, real payments and soft launch are open.

This is the execution plan for the [English design](_CrownofDynasties.md) and [Bahasa Indonesia design](_CrownofDynasties_id.md). Their gameplay specifications are the design reference. Use the release decisions below when those documents describe conflicting rollout options. The work packages map all 48 groups in design §21.

The prototype contains a 25-hero catalog, 15 registered Nakama RPCs, Unity scripts, a scene builder, and a 10-scenario backend test suite. The previous plan reported a passing backend run. Reproduce it on a clean setup and record the result. The client currently contains an Assets directory. Check in a reproducible Unity project with a pinned editor version and package manifest, then verify the scene in Play Mode and on a phone. A backend Siege RPC is a separate milestone from playable aimed combat.

### Existing server RPCs

1. `choose_nation` — Pick nation, spawn Castle `(x, y)` on Kingdom #1, grant starter resources/items/troops, unlock Starter Hero.
2. `get_kingdom` — Sync passive resource production server-side and return Kingdom state.
3. `list_heroes` — Return all 25 Launch Heroes (or filter by nation).
4. `upgrade_building` & `complete_building` — Server-authoritative building upgrades up to Lv. 25.
5. `train_troops` & `complete_training` — Train Infantry, Cavalry, Ranged, and Siege.
6. `level_up_hero` — Level up heroes, add Might, unlock Lore Chapters 1–3.
7. `get_world_map` & `march_to_tile` — View Kingdom map, hunt Monsters (*Garuda, Naga, Nian Beast*), gather resources.
8. `guild_help` — Reduce a Guildmate's upgrade timer (duplicate-help protected).
9. `play_dynasty_siege` — Run hero defense stages for Gold & crafting materials.
10. `forge_gear` & `equip_gear` — Craft and equip cultural gear (*Keris Majapahit*, *Keris Taming Sari*, etc.).
11. `use_item` — Activate *Peace Shield 4h*, *Anti-Scout 8h*, *Guardian's Seal*, and *15m Speedup*.

## 2. Release decisions

- **First playable:** Indonesia and Malaysia, active Dynasty Siege, rebuild, first troop batch, Campaign Chapter 1, reconnect and saves. Treat the trial Legendary as a follow-up within this milestone after basic combat works.
- **Soft launch:** One shared Kingdom; EN and ID; city queues, gathering, hunt and Forge, Guilds, rallies, PvP protections, Battle Planner, operations board, and a small Throne War test. Use cosmetic rewards.
- **Public v1.0:** Android and iOS, five nations and 25 heroes, validated core progression, Throne War and cosmetic purchases. Enable expanded Wonder rules only after the first format passes. The 7 premium acquisition slots remain candidates pending economy and fair-play review.
- **Global Nation Choice:** Any player worldwide can freely pick any nation (no IP/region lock); players from different nations can join the same Guild together, and can switch nations later via a *Dynasty Charter* item without losing Castle progress.
- **Seasonal additions:** Move Fortress War, two-Kingdom KvK, 5v5 Colosseum, gacha, paid progression, and additional localization to gated rollouts. Add MS, ZH, JA, DE, VI, TH and Filipino when each locale and its support materials pass QA. Steam follows mobile.
- **Items:** Inventory and starter items follow their enabling systems. Keep the 40 signature items as individually gated candidates. Each needs an acquisition source, eligibility, effect, limit, failure behavior and retry tests before activation.

## 3. Milestones and exit gates

The former 24-week plan is a planning assumption for the first mobile release. Estimate each package after validating the prototype, staffing and asset lead times. Reforecast after milestones A, B and C. Seasons ship by readiness and active population.

### A. First playable on a phone

- **Owners:** Client and Server lead delivery. Product, Game Design, Content and QA validate the flow and assets.
- **Entry:** Reproduce the Nakama build. Open the Unity project from a clean checkout, run the scene and agree the account, action and reward contracts.
- **Exit:** Both starting nations complete the path from sign-in through Siege, rebuild, 30 trained troops and Campaign Chapter 1. Validate defeat/retry, exact tutorial costs, one-time rewards, and closing the app during training. Record a phone build and evidence.
- **Status (2026-12-09):** Packages 01–07 are built and pass on the local server (`Code/server/test_milestone_a.mjs`, 17 checks) and in the Unity 6000.6.12f1 editor (15 EditMode, 2 PlayMode end-to-end runs, one per nation). Editor evidence: [Evidence/milestone-a-editor](Evidence/milestone-a-editor). Still open: phone build and recording, server-side battle replay, final art and voiceover, and the trial Legendary (built, switched off). Details: [Code/README.md](Code/README.md#milestone-a-status).

### B. Shared Kingdom and solo multiplayer systems

- **Entry:** A passes. Agree the map state, troop reservation, economy and combat outcome contracts.
- **Exit:** Two accounts share one Kingdom without duplicating tile rewards, troops or inventory. Verify gather, recall, hunt, wounds, Forge/equip, protection eligibility, timer breakdowns and Battle Planner with stale information. Record the first load and reconnect run.
- **Status (2026-12-09):** Packages 08 (map), 09 (marches and gathering), 10 (Monster Hunt and Forge), 11 (Inventory), 15 (Recovery and reports), 17 (Battle Planner) and 19 (Timer breakdown) are built with placeholder art and pass `Code/server/test_milestone_b.mjs`, `test_milestone_b_hunt.mjs`, `test_milestone_b_inventory.mjs`, `test_milestone_b_recovery.mjs`, `test_milestone_b_planner.mjs` and `test_milestone_b_timers.mjs` (two accounts racing for one tile or monster, recall, credit once, depletion, wounds, one Forge Token, Bronze Bracer forged and equipped, items granted once, invalid uses leave stock intact, simultaneous retries consume once, starter overflow recovered in order, viewer-safe shared reports, mail rewards claimed once, recall and heal retries reconciled, base and reduced times across construction, research, training and recovery kept after reconnect, presets planned with the server's own fight formula, stale and private scout intel flagged, unavailable troops flagged with the reason, past fights explained and replayed with another mix) plus the Unity PlayMode flows. Open in 08: Guild pins and chat links (need package 12). Open in 15: Guild mail (package 12) and player-vs-player scout and combat reports (package 14). Open in 17: hints and explanations cover monster hunts only until player combat exists (packages 13 and 14). Open in 19: Guild Help without Guilds (package 12). Every Milestone B package is built in the editor; none of 10 to 19 has been checked on a phone. Details: [Code/README.md](Code/README.md#milestone-b-status).

### C. Guilds, PvP and soft launch

- **Entry:** B passes. Set up moderation, support, event scheduling and release monitoring.
- **Exit:** Two players complete Guild Help and Dark Citadel. Multiple Guilds test a reinforced castle defense and one Wonder war. Verify simultaneous arrivals, post-loss shielding, local event times, cancellations, tie/close rules, troop return, and one-time reward settlement. Validate the EN and ID mobile builds and run a limited soft launch.
- **Status (2026-12-10):** Packages 12 (Guilds), 13 (Dark Citadel), 14 (PvP scouting and defense), 16 (First Throne War) and 18 (Guild Operations Board) are built in the editor with placeholder art and pass `Code/server/test_milestone_c_guilds.mjs`, `test_milestone_c_citadel.mjs`, `test_milestone_c_pvp.mjs`, `test_milestone_c_board.mjs` and `test_milestone_c_throne.mjs` (Guild Help between two members, a two-member Citadel rally, simultaneous attacks resolved in dispatch order, a shield raised mid-march, a full Embassy, reinforcement wounds going to their owner, Watchtower and Anti-Scout intel, repeat-attack protection, post-defeat protection, officer permissions, a pinned rally's cancellation seen after reconnect, control of the Wonder traded, closing arrivals turned home, a tie decided by the holder at the close, every troop returned, rewards claimed once, the winner's national Wonder on the map) plus Unity PlayMode flows for each package. A finishing pass the same day added Watchtower and Embassy upgrades, map markers (Guild pins, Citadels, PvP marches, the Wonder holder), background settlement of arrivals, rallies and the war (`test_milestone_c_settler.mjs`), a first-draft EN/ID language switch for UI labels, and moderation of chat reports (`test_milestone_c_moderation.mjs`). Not done: phone check, EN/ID mobile validation with a native review of the Indonesian text, Indonesian server messages, soft launch. Details: [Code/README.md](Code/README.md#milestone-c-status).

### D. Public mobile release

- **Entry:** C passes and Product approves the observed stability, economy, participation and device results.
- **Exit:** Sign off five nations, 25 heroes, Castle 25/T4 progression, content, account recovery, cosmetics, and production support. Run Android and iOS closed beta, store purchase/restore/refund tests, representative device performance, load tests, and a backup restore and rollback rehearsal. Release gradually and pause rollout on critical progression or settlement defects.

### E. Post-launch seasons and competitive additions

- **Entry:** D is stable. Each feature has a named owner, approved scope, telemetry and a kill switch or documented rollback.
- **Exit:** Launch small pilots independently. Validate Fortress War first and match two active Kingdoms before enabling KvK. Gate Arena, Guild Credits, royal appointments, optional monetization and localization separately. Review participation, balance, settlement and support issues before expanding.

### F. Major expansions and Steam

- **Entry:** The relevant E dependencies pass and the population justifies expansion.
- **Exit:** Treat each new war format, map system, roster wave, Steam deployment, migration and merge as a separate release. Rehearse data conversion, player movement, rollback and rewards using production-like data before enabling changes.

## 4. Work packages and acceptance checks

Role owners are assignments for planning. Assign one named person accountable for each package before sprint commitment. Dependencies below are in addition to the milestone entry criteria. All package checkboxes start open until playable evidence is attached. For composite groups, track each listed subfeature separately in the sprint backlog.

### First playable

- [ ] **01. Opening and onboarding** (A, Product + Client). Skippable Shattered Crown intro, nation choice, a guided objective path through the first Guild rally, and clear victory and retry screens.
  - **Depends on** Playable city and Siege.
  - **Pass when** Both starter nations can skip the intro, finish the guided opening within five minutes on a phone, and retry a defeat. Extend objectives through the first rally in C.

- [ ] **02. Starter heroes** (A, Content + Client). Pattimura and Parameswara, hero stats and distinct aimed Ultimates, trial Legendary after the core tutorial works, and starter/full-gear art references.
  - **Depends on** Hero catalog and art references.
  - **Pass when** Both starters have distinct aimed Ultimates, approved art, and visible effects. The trial Legendary is added after the starter-only flow passes.

- [ ] **03. Dynasty Siege** (A, Client + Server). One fortress map, selectable hero positions, enemy waves, boss, gate health, and a one-time victory reward.
  - **Depends on** Starter heroes and save.
  - **Pass when** Position and aim against several waves, win while the gate survives, and receive the first reward once across retries.
  - **Update (2026-12-14, local server only; not ticked):** the nation's trial Legendary now fights beside the starter hero (`TRIAL_LEGENDARY_ENABLED` on, design §12), with a hero switch on the battle screen. To keep the lesson (aim Ultimates to win, build towers for 3 stars), the trial hero fights at half Attack and the rebels have 80% more HP; 25 seeds per bot pass the EditMode balance rules for both nations. The server now replays the battle record (`battle_sim.ts`, a port of `BattleSimulation.cs`) and decides the result itself: a forged victory or a defeat claimed as a victory is refused. `test_milestone_a` and `test_package_49_gameplay` pass. Unity not yet run (EditMode `BattleReplayCrossCheckTests` compares the two simulations). **Second update (2026-12-14):** siege wins sent by an older game version (no battle record) are refused, but a GM can allow them for up to 30 days with the remote setting `siege_legacy_reports` (`{enabled, until}`), so players on an old build are not blocked during an update; the range checks still apply. The trial hero's Attack share is now set per Nation (China 0.35, Japan 0.47, Turkey 0.45, the rest 0.5): all 9 Nations pass the balance rules over 25 seeds.

- [ ] **04. Castle rebuilding** (A, Server + Client). Castle, Wall, Barracks, Farm, and Lumber Mill, funded by the opening reward.
  - **Depends on** Siege reward.
  - **Pass when** Repair Castle and Wall, open the Barracks, and activate Farm and Lumber Mill with exactly the guaranteed tutorial budget.

- [ ] **05. Troop training** (A, Server + Client). One initial training order, Infantry/Ranged/Cavalry counters, automatic garrison delivery, and a practice encounter without permanent losses.
  - **Depends on** Barracks and saves.
  - **Pass when** The first batch yields 10 troops of each core type once, including across a disconnect. Practice teaches the three counters and leaves the garrison unchanged.

- [ ] **06. Campaign Chapter 1** (A, Content + Client). One stage per starter nation, dialogue, hero formations and Ultimates, first-clear EXP and Timber, replay, and the Heritage Dossier bonus objective.
  - **Depends on** Training completion and Siege controls.
  - **Pass when** Play both nation stages. First clears award 100 EXP and 50 Timber once; the replay bonus grants one Heritage Dossier.

- [ ] **07. Account and save** (A, Server). Sign-in, server-authoritative progress, resources and timers, resume after disconnects, and one-time rewards.
  - **Depends on** Unity/Nakama contract.
  - **Pass when** Reopen after a disconnect or restart, resume timers and progress, and verify simultaneous retries do not duplicate charges or rewards.

### Multiplayer soft launch

- [ ] **08. Three-ring Kingdom** (B, Client + Server). Starter areas, Guild zones and chokepoints, the Imperial ring, and the Central Wonder. Add zoom, coordinate links, search, bookmarks, Guild pins, and visible march lines.
  - **Depends on** A Campaign clear and map storage.
  - **Pass when** Navigate the three rings, find targets by coordinates or radar, save/share permitted pins, and see synchronized marches between two clients.

- [ ] **09. Marches and gathering** (B, Server + Client). Troop selection, travel previews, Food and Timber tiles, carrying capacity, tile depletion, return, and recall.
  - **Depends on** Map and garrison.
  - **Pass when** Dispatch one slot, test two players competing for a tile, credit a valid load once on return, and complete recall and reconnect cases.

- [ ] **10. Monster Hunt and Forge** (B, Server + Content). Starter monster, loot and wounds, guaranteed first Forge Token, Bronze Bracer recipe, gear equip, and a visible equipment change.
  - **Depends on** Marches, recovery and inventory.
  - **Pass when** Clear the starter hunt, grant one Forge Token, craft and equip one Bronze Bracer, and preserve loot, wounds and visual equipment on reconnect.

- [ ] **11. Inventory** (B, Server + Client). Materials, gear, Peace Shields, Resource Packs, and March Recall where enabled. Show costs, effects, availability, and failed-use feedback.
  - **Depends on** Account and item rules.
  - **Pass when** Grant, use, and display the soft-launch items. Invalid uses leave stock intact; simultaneous retries consume only once.

- [ ] **12. Guilds** (C, Server + Client). Create, join, leave, directory, member roles and permissions, chat, moderation, Help, and contribution records.
  - **Depends on** Accounts and permission model.
  - **Pass when** Two accounts create/join/leave a Guild, use chat and report controls, apply one eligible Help per member, and enforce role permissions.

- [ ] **13. Dark Citadel** (C, Server + Client). Shared PvE rally, scheduled departure, troop reservations, minimum participation, cancellation, reports, recovery, and rewards.
  - **Depends on** Guilds, march slots and recovery.
  - **Pass when** Two players launch and complete a rally; underfilled rallies release reservations; departure, return and rewards reconcile on reconnect.

- [ ] **14. PvP scouting and defense** (C, Server + Client). Watchtower, scout reports, Anti-Scout, shield checks and repeat-attack protection, castle battles, Embassy reinforcements, and returning troops.
  - **Depends on** Map, Guilds, Hospital and scout visibility.
  - **Pass when** Test arrival ordering, hidden intel, full Embassy, troop ownership, shield activation mid-march and simultaneous attacks.

- [ ] **15. Recovery and reports** (B/C, Server + Client). Troop status screen, Hospital, starter overflow queue, beginner and post-defeat protection, system and Guild mail, and scout and combat reports.
  - **Depends on** March lifecycle, combat outcomes and Hospital rules.
  - **Pass when** Show where each troop is, recover starter overflow in order, publish viewer-safe reports, and reconcile recall, healing and reward retries.

- [ ] **16. First Throne War** (C, Game Design + Server). An Event Hub shows local schedules, registration, live scores, and rewards. Two Guilds contest one Central Wonder with occupation scoring, tie handling, troop settlement, cosmetic rewards, and a nation-themed Wonder transformation (castle skin, banners, crest on the shared Wonder model).
  - **Depends on** Guilds, PvP defense and Event Hub.
  - **Pass when** Two Guilds trade control of one Wonder, resolve ties and closing arrivals, return troops, settle rewards once, and see the winner's theme applied to the Wonder (castle skin, banners, crest).
  - **Status (2026-12-11, UI Kit v1):** The Wonder is one shared model for every nation; the winner shows only through tokens (accent dome and rim, accent banners, crest). `WONDER_FORMS` in `throne.ts` has labels for all five nations. `test_milestone_c_throne.mjs` passes; PlayMode `ThroneWar_RegisterHoldWinClaim` checks the tokens. Editor evidence: [Evidence/ui-kit-v1](Evidence/ui-kit-v1). Not yet checked on a phone.

- [ ] **17. Battle Planner** (B/C, Game Design + Client). March presets, tactical hints, and battle explanations.
  - **Depends on** Counter practice and authoritative combat data.
  - **Pass when** Replay with a different mix, explain actual combat factors, apply a saved preset, and flag unavailable units and stale or private scout intel.

- [ ] **18. Guild Operations Board** (C, Client + Server). Pinned rallies, rules, notices, RSVPs, and contributions.
  - **Depends on** Guild permissions and Event Hub.
  - **Pass when** Pin and RSVP to a rally, enforce officer permissions, and keep notice and cancellation status consistent after reconnect.

- [ ] **19. Timer breakdown** (B/C, Client + Server). Base time, reductions, and queue shortcuts.
  - **Depends on** Queue snapshots and Guild Help.
  - **Pass when** Compare base and reduced times across construction, research, training and recovery as queues become available. Verify values after reconnect.

### Public v1.0

- [ ] **20. Nations and heroes** (D, Content + Game Design). Indonesia, Malaysia, China, Japan, and Germany. Target 25 heroes, with 18 earnable and 7 proposed premium. Include acquisition, leveling, stars, skills, army and city passives, Might, lore, original art, and cultural audio. Nation selection visuals follow design §22.8: the starter hero and castle identity are the required per-nation content, the layout stays fixed, and key art is optional.
  - **Depends on** A hero pipeline and C balance data.
  - **Pass when** All 25 heroes across five nations have tested acquisition, skills, passives, lore, art and audio. Active offers pass fair-play review.
  - **Status (2026-12-11, UI Kit v1):** Nation select is a fixed grid of five identical cards (crest, accent trim, name, EN/ID tagline, shared castle with the nation's skin, banners and crest, starter hero portrait, name and title). Choosing a card swaps exactly three tokens: header crest, header banner motif, accent hue. China, Japan and Germany preview but show "Coming soon"; their heroes use crest-and-initials placeholders until art exists. **Update (2026-12-11):** China, Japan and Germany are open, each with a starter hero and Ultimate, a Chapter 1 stage and three Chapter 2 stages, and a per-nation advisor and castle name. Heroes without art show the crest and initials, on the HUD as well. United Dynasty stays off. `test_package_20_26_32` and `test_package_20_heroes` pass. PlayMode `UiKit_NationSelectTokens` and `Welcome_NationPreviewAndConsentControls` pass. Evidence: [Evidence/ui-kit-v1](Evidence/ui-kit-v1).

- [ ] **21. City progression** (D, Game Design + Server). Castle through level 25, walls and garrison, Watchtower, resource plots and Vault, Barracks, Siege Workshop, Hospital, Academy, Forge, Embassy, War Pavilion, Tavern, Market, and Kingdom Monument.
  - **Depends on** City queues and validated economy.
  - **Pass when** Exercise all planned building unlocks and levels through 25, resource sinks, protected balances and durable queue completion.
  - **Status (2026-12-11):** The City map now shows Watchtower, Embassy, Quarry, Vault, Academy, Ore Mine, Tavern, Market, Siege Workshop and War Pavilion. Each plot appears at its Castle unlock level and opens its building panel. Builders are 2, plus 1 at VIP 6. `test_package_21_city` passes; PlayMode `Progression_ChinaCapsVipPass` checks every plot at Castle 10. Plot positions are estimates until final city art. Not yet checked on a phone.

- [ ] **22. Research and combat progression** (D, Game Design + Server). Economy, Military, Monster Hunt, and Siege/Wonder research. Troop tiers through T4, siege and support specialists, Lord Talents, gear rarity, crafting, and presets.
  - **Depends on** City prerequisites and combat model.
  - **Pass when** Unlock all four research branches and troops through T4; validate buffs, specials, Lord Talents, crafted gear and preset application.
  - **Status (2026-12-11):** The Gear tab can equip a piece to the lead hero or take it off. `test_package_22_progression` passes. Not yet checked on a phone.

- [ ] **23. Campaign and daily play** (D, Content + Product). Nation chapters, hero lore, story and daily quests, achievements, offline rewards, and a rotating event calendar.
  - **Depends on** Campaign pipeline and event configuration.
  - **Pass when** Clear each launch chapter and reconcile daily quests, achievements, rotating events and offline rewards across resets.

- [ ] **24. Guild progression** (D, Server + Game Design). Guild ranks, gifts, emblem, rally capacity, Guild Fest, and Dark Citadel progression. Enable United Dynasty once three nations have rally-eligible signature units.
  - **Depends on** C Guilds and roster expansion.
  - **Pass when** Verify rank permissions, gifts, Guild Fest, rally capacity and progression. Enable United Dynasty after three eligible nations exist.

- [ ] **25. Kingdom objectives** (D/E, Game Design + Server). Throne War, Wonder transformation, occupation scoring, Kingdom Chronicle, and leaderboards. Expand to Outer Sanctums, royal titles, and blessings after validating the first format.
  - **Depends on** C Wonder event and scoring telemetry.
  - **Pass when** Publish Chronicle and leaderboards. Release expanded Wonder, Sanctums and royal buffs after first-format settlement and participation pass.

- [ ] **26. Economy and shop** (D/E, Product + Server). Resource and gem sources and sinks, cosmetic skins and march trails, purchase validation, and fair-play tests for proposed passes, VIP, hero packs, and convenience items.
  - **Depends on** Economy model and purchase validation.
  - **Pass when** Reconcile resource/gem flows, validate cosmetic purchase, restore and refund, then require a balance review before enabling paid progression.
  - **Status (2026-12-11):** Storage caps (20,000 base + 20,000 per Castle level + 50,000 per Vault level); passive income stops at the cap, and the HUD chips read amount / cap and say "Full". Real 15-level VIP table. VIP points come only from a free daily login streak, with a daily VIP chest. Perks are convenience only (3rd builder, guild helps, help cut, up to 5% off convenience items), and the fair-play check `vip_convenience_only` enforces that. `test_package_20_26_32` and `test_package_26_economy` pass. Evidence: [Evidence/server-suites-2026-12-11](Evidence/server-suites-2026-12-11).

- [ ] **27. Mobile experience** (D/E, Client + QA). Android and iOS landscape builds, low-spec 30 FPS mode, localized text and subtitles, notification settings and quiet hours, readable map and combat feedback, and account recovery. All nations use one shared UI/HUD kit (design §22); nation switching swaps theme tokens only. Start soft launch in EN and ID, then add MS, ZH, JA, and DE after testing.
  - **Update (2026-12-14, push, local server only; not ticked):** `push.ts` sends phone pushes through Firebase Cloud Messaging (Android, and iPhone through Firebase's APNs link) for what other players do: an attack or scout on the castle, a Guild rally, Guild mail, and the daily event reset. It uses the same categories and quiet hours as the local notices: a push that falls in quiet hours waits and is sent as one summary when they end (attacks can be set to come through). Texts in EN, ID and MS. With no Firebase keys set on the server, every push is logged as `no_provider` and nothing is sent. Client: `PushTokens.cs` registers the phone's token (Firebase code behind the `COD_FIREBASE_MESSAGING` define, because the Firebase Unity SDK is not installed yet). `test_package_50_push` passes.
  - **Depends on** Build pipeline, account recovery and localization.
  - **Pass when** Test Android and iOS builds, 30 FPS on the selected low-spec device, quiet hours, account recovery, and each approved locale. The UI passes the design §22 kit checklist on phone at 1080p and 720p in EN and ID: AA contrast, minimum type sizes, safe areas, ≤ 2 alert badges, one frame language, World Map entry present, no baked text, and the persistent chat widget on every screen (preview + badge, or badge-only on immersive screens).
  - **Status (2026-12-11, UI Kit v1):** One token source (`UITheme.cs`); `UIKit`/`HudArt` colours alias it; per-nation UI skins and blue faces removed; hex colour tags replaced by theme tags. The City and World share one HUD inside the 48 px margin of the 1920×1080 layout: profile plate (portrait, crest, name and tag, Might, VIP, Kingdom #, time, Settings), chat top-center with an unread badge, resources with per-hour production, tools ≥ 96 px, quest tracker above the one dock, round button reading WORLD MAP in the City and CITY in the World, ≤ 2 alert badges enforced. Server: `test_milestone_c_throne` and `test_package_27_mobile` pass; Unity EditMode 34/34 and PlayMode 29/29 (`UiKit_HudConformance` checks sizes, taps, margin, badges, chat and the round button at 1080p in the editor). Evidence: [Evidence/ui-kit-v1](Evidence/ui-kit-v1). **Update (2026-12-11):** EditMode `TextTokens_MeetAaContrast` checks every text token on every surface step at WCAG AA 4.5:1 or better (the lowest is 5.33:1). The VIP table and storage caps are done (package 26). EditMode passes 35/35. Still open: phone check at 1080p/720p and the chat widget on non-HUD screens.

- [ ] **28. Operations** (D, Ops + Server). Server-authoritative timers and combat, reconnect and reward consistency, moderation and player reports, crash telemetry, GM console, battle and economy logs, player support, server-driven events, and load and recovery tests.
  - **Depends on** Server metrics and moderation permissions.
  - **Pass when** Rehearse event scheduling, report handling and account support, audit GM and economy actions, and pass load, backup restore and reconnect drills.
  - **Status (2026-12-11):** Static GM web console at `Code/tools/gm-console/index.html`: dashboard, remote config, player lookup and economy log, grants, offer review, live events, tickets, telemetry and audit. It was checked against the local server. Castle placement uses a cell index (`castle_cells`, 3×3 cells, claimed with create-only writes) instead of reading every castle. With about 3,700 castles, 30 simultaneous sign-ups take 3.7 s and stay at least 5 apart; `test_milestone_a` passes again. When the sampled spots are taken, one scan of the index finds any gap left in the Starter Lands. If the ring is truly full, sign-up returns an error instead of stacking castles on one spot. `map_view`, `get_world_map`, the GM name lookup and the economy dashboard now read castles with one bounded SQL query instead of listing them all (map_view ~80 ms, lookup ~30 ms with about 3,800 castles); `get_world_map` returns the castles within 60 of the caller's castle. Castles stacked on one spot by the old code move to a free spot the next time their owner opens the map. The GM dashboard shows how full the Starter Lands are; at about 95% it says to open a new Kingdom, which is package 46. Open: load tests.

### Competitive additions

- [ ] **29. Scalable Dynasty Siege minigame** (D/E, Client + Content). Permanent mode with 30–60s rounds, a data-driven `siege_variants.json`, Daily and Endless modes, one shipped variant per week, and ad-creative capture. See §20.2.
  - **Depends on** A Siege and validated remote config.
  - **Pass when** Ship a short Story/Daily variant with a once-only reward, then validate Endless, leaderboard, analytics, capture, and safe config rollback.

- [ ] **30. 3-minute short-session loop** (D, Product + Client). One-tap entry (Daily Siege, quick arena, or a town decision) that gives a meaningful action within three minutes without waiting on timers.
  - **Depends on** Playable Daily Siege or town objective.
  - **Pass when** A returning player can complete a meaningful action within three minutes without waiting for a timer.

- [ ] **31. Share / viral layer** (E, Client + Product). Auto-generated hero-pull reveals, war-report cards, and 15-second siege highlights, plus a referral loop with real rewards and one-tap share to TikTok, WhatsApp, and Discord.
  - **Depends on** Approved share assets, consent and referrals.
  - **Pass when** Generate shareable results and clips, verify platform handoff and eligibility, and cap and deduplicate referral rewards.

- [ ] **32. Live-ops engine** (D/E, Ops + Product). Battle Pass, seasonal chapter meta, weekly rotating events, remote config, offer A/B testing, and an economy dashboard.
  - **Depends on** Config, event calendar and telemetry.
  - **Pass when** Run a full event cycle and dashboard reconciliation; add paid pass and offer tests only after release and economy gates.
  - **Status (2026-12-11):** 28-day seasons (season 1 started 2026-11-30). Battle Pass with 30 tiers, free and premium tracks, a weekly chapter of 3 challenges, and a season finale. Remote config is GM-only, whitelisted and audited. A/B test `shop_ladder_order` counts exposures and conversions. Economy dashboard: players, active players, Gem sources and sinks, drift, players at the cap, revenue, ARPDAU, payer mix, pass owners and A/B rates. The premium pass stays closed until a GM review. `test_package_20_26_32` passes. No full event cycle has been run yet. Evidence: [Evidence/server-suites-2026-12-11](Evidence/server-suites-2026-12-11).

- [ ] **33. Hero banner / gacha** (E, Economy + Server). Banners with a transparent pity counter, guaranteed Legendary pity cap, and a steady release drip.
  - **Depends on** Published odds, fair-play and regional review.
  - **Pass when** Exercise banner draws, pity guarantees and account persistence with earnable competitive counters; enable only after approval.

- [ ] **34. Monetization ladder** (E, Product + Economy). First-purchase pack, monthly card, Battle Pass, hero packs, and cosmetic skins, with fair-play guardrails intact.
  - **Depends on** Observed shop performance and purchase QA.
  - **Pass when** Validate offer eligibility, pricing display, purchase/restore, refunds and fair-play bounds before activating each offer type.

- [ ] **35. Quick competitive PvP** (E, Game Design + Server). 5v5 Hero Arena with no permanent troop loss, promoted from v1.1 to launch.
  - **Depends on** Hero combat balance and matchmaking.
  - **Pass when** Complete a 5v5 match, handle disconnects and ties, grant rewards once, and verify there is no permanent troop loss.

- [ ] **36. SEA localization depth** (E, Content + QA). ID, MS, VI, TH, and PH (Tagalog) localized at soft launch.
  - **Depends on** Localized UI pipeline and approved markets.
  - **Pass when** Check translation, truncation, fallback and support materials for MS, VI, TH and Filipino. Promote individual locales only after device QA.
  - **Status (2026-12-11, Unity Editor only; not ticked):** Settings → Language offers English, Bahasa Indonesia, Bahasa Melayu, Tiếng Việt, ภาษาไทย and Filipino; the map's language button cycles through them. MS, VI, TH and Filipino are machine-assisted drafts of 65 core labels (HUD, tools, city, map actions, Guild basics, common buttons) in `Code/client/Assets/Scripts/UI/LocSea.cs`; every other label shows in English. Text uses the device's own fonts (no font bundled), so Thai and Vietnamese glyphs depend on the phone. EditMode `SeaLocales_CoverCoreKeysAndFallBack` checks coverage and fallback. Not done: native review, truncation and glyph checks on phones, server messages, store and support materials.

- [ ] **37. Anti-cheat and fraud** (D/E, Ops + Server). World-map bot detection, RMT and third-party top-up fraud detection, rate limiting, and GM anomaly tools.
  - **Depends on** Audit logs and economy signals.
  - **Pass when** Review test bot and fraud alerts in moderation tools, verify rate limits and review/appeal workflow, and measure false positives before enforcement.

- [ ] **38. Low-end performance budget** (D, Client + QA). Download-on-demand, sub-1 GB install, 30 FPS preset, and low-RAM texture tiers.
  - **Depends on** Addressables, device matrix and profiling.
  - **Pass when** Verify the sub-1 GB initial install target and sustained 30 FPS preset on selected low-RAM devices, including asset update and fallback.
  - **Status (2026-12-11):** No change this session. The sub-1 GB install and 30 FPS still need a device run.

### Post-launch and expansion

- [ ] **39. Weekly Fortress War and two-Kingdom KvK** (E, Game Design + Server). Neutral forts, server matchmaking, preparation scoring, battle objectives, anti-point-trading, auto-return, revival, and contribution rewards.
  - **Depends on** Stable C/D Throne War and two active Kingdoms for KvK.
  - **Pass when** First run Fortress War; then validate KvK preparation, matchmaking, scoring, anti-point-trading, auto-return, revival and reward reconciliation.

- [ ] **40. Larger war modes** (F, Game Design + Server). Tri-Realm War, Grand Emperor War, Guild War Arena, Nations Cup, Naval Armada, equalized championship, Blood Moon, and NPC Imperial Invasion.
  - **Depends on** Stable two-Kingdom events and population for each mode.
  - **Pass when** Pilot each mode independently. Verify scoring, ties, abort, reconnect and reward settlement for Tri-Realm, Grand Emperor, Guild Arena, Nations Cup, Naval Armada, equalized, Blood Moon and NPC Invasion.
  - **Update (2026-12-14, local server only; not ticked):** Naval Armada sails from the nearest harbour by the sea lanes (`map_water.ts`): each fort shows its own travel time and route, a Guild-held harbour and the monsoon change it. `test_package_40_war_modes` passes. Unity not yet run.

- [ ] **41. Guild and hero social systems** (E/F, Server + Product). Player-built Guild Fortress, Alliance Tech, chat translation, auto-join rallies, hero lending and mentorship, and historical hero bonds.
  - **Depends on** Stable Guilds, moderation and territory.
  - **Pass when** Verify permissions and state transitions separately for Guild Fortress, Alliance Tech, chat translation, auto-join, hero lending, mentorship and hero bonds.

- [ ] **42. Advanced map tactics** (F, Game Design + Client). Fog of war, terrain and weather, roads and high ground, repairable bridges, outposts, shrines, neutral tribes, world bosses, aquatic routes, trade caravans, and tactical overlays.
  - **Depends on** Shared map simulation and Guild territory.
  - **Pass when** Pilot each terrain, weather, fog, bridge, route, world boss and territory rule; verify visibility, navigation, map performance and event settlement.
  - **Status (2026-12-11, local server and Unity Editor only; not ticked):** Pilot set in `Code/server/src/tactics.ts`: 36 weather regions that change every 2 hours (fog hides other players' marches more than 25 from your castle unless Watchtower 4 or same Guild; monsoon makes marches 25% slower); the Weather Horn sets your region for 2 hours; high ground gives a castle +10% garrison defense; a Guild plants an Outpost Banner on a pass for 24 hours and its marches through that pass are 15% faster; a world boss per Kingdom (shared HP, 5 attacks a day, damage ranking, returns one level higher an hour after it falls); the Monster Lure calls a private monster for you and your Guild; trade caravans carry up to 50,000 resources between Guildmates. The map overlay (`overlays.tactics`) carries weather, outposts, lures and the boss. `test_package_42_tactics` passes. Client: the Boss tab of the Adventure panel; **update (2026-12-12):** the Field panel's Tactics tab (`field_view`) blows the Weather Horn, plants Outpost Banners, lures and hunts monsters, sends and unloads caravans, and lists Guild Signal Flares. **Update (2026-12-12, second pass):** the world map draws the tactics overlay with placeholder shapes: fog and monsoon regions as tinted squares, Guild outposts, lured monsters, the world boss and Guild Signal Flares as markers (PlayMode screenshot 158). **Third pass (2026-12-12):** `Code/server/src/map_world.ts` adds Royal Highways (the road part of a route between the passes and the Wonder is 30% faster, for every march and caravan), two capturable Buff Shrines (Wisdom: +10% research speed; Valor: +5% attack power; a Guild takes one by striking harder than its guard, first 20,000 spirit power and then the holder's winning strike, and holds it 8 hours), and six hidden Neutral Tribes per Kingdom (rumors give the direction; a 1,000-Food search finds a village within 20 and gives Tech, Troops or Lore once). `test_package_42b_world` passes; the Field panel's World tab and the map markers show them (screenshot 160). Not built: repairable bridges and aquatic routes (the server map has no rivers), terrain combat modifiers, final weather art; map performance not measured. Shrine guard and tribe rewards are first-pass numbers.
  - **Update (2026-12-14, local server and compile check only; not ticked):** bridges, harbours and sea routes (`map_water.ts`, `test_package_42c_water`) with a client Sea tab, map overlay and a By land / By sea choice for marches and attacks. Unity not yet run.
  - **Update (2026-12-14, local server only; not ticked):** terrain combat modifiers (`terrain.ts`): plains, forest, swamp, river and hill change Infantry, Ranged and Cavalry power in hunts, the Battle Planner, castle attacks and defense; Cut Nyak Dien's forest Ultimate now has forest to fight in. Balance pass: shrine spirits 150,000 (was 20,000), Neutral Tribe gifts about an hour of play each, world boss HP 1,000,000 × level^1.5 (was 200,000 × level); reasons in `balance_proposal.md` Part 3. `test_package_49_gameplay`, `test_package_42_tactics` and `test_package_42b_world` pass. Unity not yet run.
  - **Update (2026-12-15, local server only, client not compiled; not ticked):** map events from the design (§17) in `map_events.ts`, `test_package_52_map_events`: a 24-hour weather forecast for the castle or any point (Weather Horns included); a Gold Rush meteor in the Guild Zones every 4 hours that burns for 90 minutes (guard 30,000, the holder's guard tires 1% a minute, 3 strikes per lord, 1,500 Gold a minute held, the last holder adds 20,000 Gold and 2 Speedups (60m), the old holder gets a push); a Wandering Merchant in the Starter Lands for 2 hours every 6 hours with 4 Gold offers, each once per visit. Client: Field > Events tab, map markers, the next weather in the Tactics tab. Unity not yet run.
  - **Update (2026-12-15, second pass, local server only, client not compiled; not ticked):** jungle warfare from §17 (`ambush.ts`, `test_package_53_jungle`): an Ambush Camp hides home troops in a forest within 60 of the castle for 6 hours; an attack whose route passes within 15 is struck before the gate and loses up to 25% of its power by day or 35% at night (night ambushes hit 50% harder), the camp loses 10% each time and goes home after 3 ambushes; the attacker learns of it only in the report. A day/night cycle on Western Indonesia Time (night 18:00–06:00) is on the map overlay. Castle banners (Recruiting!, Peace, please, Ready for war, Open to trade, Out hunting, Celebrating!) show over the castle for 12 hours. Client: Field > Camp tab, banner bubbles and your camp on the map. Unity not yet run.
  - **Update (2026-12-15, tenth pass, local server only, client not compiled; not ticked):** KvK Clash of Realms (`kvk_clash.ts`, `test_package_61_clash`), from the KvK Week 2 notes: themed preparation days that score double, a +10% War Buff for the preparation winner, Unity Lock (no castle attacks at home during the battle), free Cross-Realm Teleports with crimson [K#] nameplates and half-time marches, no capture points for castles under level 10, 14-day MVP titles with Gems, and matchmaking by Might bracket. GM switch `clash`. Unity not yet run.
  - **Update (2026-12-15, ninth pass, local server only, client not compiled; not ticked):** the glory of the great wars (`war_glory.ts`, `test_package_60_glory`), from the Tri-Realm and Grand Emperor notes: War Report Cards to share after every war-front event, Rally Break (a holder that repels a strong attack takes 10% of the attacker's points), Truce badges with the betrayal countdown, the Golden Tri-Realm Trophy and a 30-day Supreme Emperor with a crown castle and a blessing for all three Kingdoms, and the Grand Emperor's 90-day reign with Global Royal Titles, Gift Chests, one Global Festival and the Hall of Emperors. GM switches `glory` and `emperor`. Unity not yet run.
  - **Update (2026-12-15, eighth pass, local server only, client not compiled; not ticked):** the wilds (`wilds.ts`, `test_package_59_wilds`), from §17 and the Tri-Realm notes: Kingdom Biomes (Archipelago, Highland, Frontier) that change weather and march speed, Minor Tribe Alliances (hire a tribe warband for your next attack; in a Tri-Realm war Kingdoms bid Gold for the tribes' side, last place counts twice), and Behemoth Lairs (a Guild hunt with 10 hunters tames the Leviathan or the Volcanic Garuda, which can be summoned once in a Throne War). GM switches `biomes`, `mercenaries`, `behemoths`. Unity not yet run.
  - **Update (2026-12-15, seventh pass, local server only, client not compiled; not ticked):** a living map (`map_life.ts`, `test_package_58_map`), from §17: Guild territory squares in the leader's nation colours (+5% defense at home behind the GM switch `territory`), a daily border frame played as a 10-second timelapse in the Chronicle, smoke over a castle that fell in the last hour, shield timers, the King's statue, hero names and nation flags on marches, and live battles with crossed swords and draining health bars. Unity not yet run.
  - **Update (2026-12-15, sixth pass, local server only, client not compiled; not ticked):** Kingdom rivalry (`rivalry.ts`, `test_package_57_rivalry`), behind the GM switch `rivalry`: Spirit of Resistance gives a fallen castle +15% home defense for 24 hours; Underdog Resistance gives +25% to a Kingdom struck by both rivals in a Tri-Realm War; winning a KvK claims the loser's Regional Relic for 14 days; a Win-Streak Hall of Fame; the Kings' Council with 4-hour Non-Aggression Pacts and a 30-minute warning before breaking one. Unity not yet run.
  - **Update (2026-12-15, fifth pass, local server only, client not compiled; not ticked):** the King's realm (`royal_realm.ts`, `test_package_56_realm`): four Outer Sanctums around the Wonder add points to a Guild that holds them in the Throne War (§10); while a King reigns the whole Kingdom gets the King's nation's Heritage Blessing, behind the GM switch `blessings` (§10/§16); the King gives 5 Royal Reward Chests to lords who fought in the war (§10). Unity not yet run.
  - **Update (2026-12-15, fourth pass, local server only, client not compiled; not ticked):** spoils of war (`war_spoils.ts`, `test_package_55_spoils`): Gather Orders send a gathering march out again when it gets home, up to 5 times, also while the lord is away (§17 "Smart Auto-Gather Queue", free for everyone); a Battlefield Gem Mine opens where the War Heat-Map has 3 clashes in a day (§17 "Post-War Gem Mines") and pays Gems to whoever holds it; a lord who attacks you twice in 72 hours becomes your Nemesis and your attack on them gains 15%. Unity not yet run.
  - **Update (2026-12-15, third pass, local server only, client not compiled; not ticked):** the living front (`frontline.ts`, `test_package_54_front`): a gathering or hunting march still on its way can turn once to a free tile of the same kind within 120 units (§17 "Redirect marches mid-way"); an attacker can send a Champion Duel ahead (§11), where the two lead heroes fight and the winner's side gains 10%; a War Heat-Map marks every castle battle, ambush and duel for 24 hours on the map and in Field > Front. Unity not yet run.

- [ ] **43. PvE and collection** (E/F, Content + Game Design). Hero Colosseum PvP, Guardian Beasts, Trial of Ages, relics and museum, cultural festivals, Royal Decrees, and Living Throne Room.
  - **Depends on** Collection, hero balance and reward pipelines.
  - **Pass when** Run each mode or collection through unlock, success/failure, rewards and reconnect. Arena uses its dedicated gate above; release the remaining systems separately.
  - **Status (2026-12-11, local server and Unity Editor only; not ticked):** `Code/server/src/pve.ts`: Guardian Beasts (one per Nation, Sanctuary at Castle 15, hatch and feed to Lv.10; Garuda and Kitsune add attack, Naga garrison defense, Azure Dragon research speed, Rhine Griffin Cavalry power, all applied in real fights and timers); the Trial of Ages (100 floors, 10 attempts a day, three best heroes, a relic every 10th floor, Relic Compasses on floors 5–85); the Hall of Relics (10 fictional relics, Nation sets give 100 Gems, the Relic Compass opens a private Ancient Ruin for an hour); Royal Decrees (only the King, 24 hours, 72-hour cooldown: Harvest Festival, Martial Law, Scholarly Era for the whole Kingdom); five Nation festivals with a daily gift, double for the home Nation, windows moved by GMs (`gm_festival`). The Hero Colosseum is the Arena (package 35). `test_package_43_pve` passes; PlayMode `Adventure_TabsBeastTrialBoss` passes. **Update (2026-12-12):** the Field panel's Court tab lets the King proclaim a decree and shows the cooldown (PlayMode `Field_CourtTacticsItems`). Not built: the Living Throne Room (3D art), beast art and animations.
  - **Update (2026-12-14, not ticked):** the Living Throne Room is built as a panel (`throne_room.ts`, Adventure > Throne): 5 heroes and 3 relics on show, respect from visitors. 3D art not built; Unity not yet run.
  - **Update (2026-12-14, local server only; not ticked):** balance pass: Guardian Beasts give +1% a level for attack and research (was +2%), +2% for defense and Cavalry; Trial of Ages floors grow 5.7% (was 6%), so a fully upgraded team finishes floor 100 without a beast. Reasons in `balance_proposal.md` Part 3. `test_package_43_pve` passes.

- [ ] **44. Progression and world expansion** (F, Content + Game Design). Castle levels 26–30 and T5, Hero Awakening, capture and ransom, combat replays, Blitz Kingdoms, returning-player events, and a Kingdom Gazette. Expand toward 90 heroes and nine nations.
  - **Depends on** Stable T4 economy, roster pipeline and event operations.
  - **Pass when** Validate levels 26–30/T5, awakenings, replays, capture, Blitz, returning-player progress and Gazette separately. Verify each roster wave and the 90-hero count.
  - **Status (2026-12-11, local server only; not ticked):** `Code/server/src/expansion.ts`, every part behind its own GM switch (`gm_expansion`), all off by default: Castle 26–30 and Tier 5 research (Castle 30); Hero Awakening (5 stars and max level, +10 level cap, passive ×1.2); capture and ransom (a lost lead hero can be captured for 24 hours, ransom 1,000 Gold per level, paid once); combat replays (`replay_view`, viewable by anyone with the id); returning-player gifts for 7 days after 14 days away; the weekly Kingdom Gazette (news, top Might, new lords, Throne War). `test_package_44_expansion` passes. Client: the News tab shows comeback gifts and the Gazette. **Update (2026-12-12):** the Field panel has client screens for Awakening and ransom (Heroes tab) and replays (Replays tab, from your castle-battle reports). Not built: Blitz Kingdoms, the roster waves toward 90 heroes and nine Nations.
  - **Update (2026-12-14, not ticked):** Blitz Kingdoms (`blitz.ts`, `test_package_44b_blitz`, Adventure > Blitz) and the hero waves of 25 and 40 heroes with Thailand, Vietnam, Turkey and Britain (`heroes_waves.ts`, closed until a GM opens them). Unity not yet run; the 90-hero count and each wave still need a design check.
  - **Update (2026-12-14, not ticked):** the Speedup (60m) that Blitz rewards give was missing from the item list; it is now an item. `test_package_44b_blitz` passes.

- [ ] **45. Items and commerce** (E/F, Economy + Server). Roll out the 40-item candidate catalog with its dependent systems. Review usage and economy impact before enabling additional speedups, web top-up, and creator codes.
  - **Depends on** Inventory and each item's gameplay dependency.
  - **Pass when** Track each of the 40 catalog items individually. Verify eligibility, consumption and effect; separately reconcile web top-up and creator attribution before rollout.
  - **Status (2026-12-11, local server only; not ticked):** `signature_items` lists all 40 catalog items, each with its own state; 18 are live (`Code/server/src/signature_items.ts`), including the five that need packages 42/43 (Weather Horn, Outpost Banner, Monster Lure, Caravan Permit, Relic Compass). Web top-up (`web_topup_paid`, server-to-server, HMAC-signed, granted once) and creator codes (attribution, refunds reconciled in `gm_commerce`) are behind GM switches, off by default. `test_package_45_items` passes. **Update (2026-12-12):** 22 of 40 are live: Timekeeper's Hourglass (pauses Anti-Scout and Battle Elixir; `boosts_resume`), Signal Flare (Guild-only map marker, 1 hour, 3 per Guild), Guild Muster Notice (officers mail members who have not answered an operation; `guild_muster`, Muster button on the Operations Board) and Wonder Chronicle Seal (personal Chronicle entry) pass `test_package_45b_items`. The Field panel's Items tab shows the catalog, active effects and the creator code. **Second pass (2026-12-12):** 24 of 40 are live. Royal Ceasefire Pact (#12: a Guild Leader offers 24 hours without attacks or scouts, the other Leader accepts or declines; checked when a march is sent) and Supply Drop Beacon (#32: a crate for the Guild, 5 shares of 5,000 Food, 5,000 Timber and 1,000 Stone) pass `test_package_45c_items`; the Field panel's Guild tab offers, answers and claims them. **Third pass (2026-12-12):** 28 of 40 are live. KvK Revival Scroll (#5: the next KvK clash revives 100% instead of 85%), Soul Link Stone (#10: 4 hours, the lead hero fights at the level of the highest-level hero), Mercenary Contract (#31: 8 hours, 1,000 hired Infantry add to the garrison's power and take no wounds) and Heritage Dossier (#39: opens the Nation's Chapter 1 dossier for a player who cleared the stage without it) pass `test_package_45d_items`; they are used from the Bag. **Fourth pass (2026-12-12):** 31 of 40 are live. Tactical Retrain Scroll (#18: 15% of one troop type at home fights as another for 4 hours, then changes back; Bag picker), Wall Trap Blueprint (#20: the next attack on the castle loses 15% of its power at the gate, used up) and Siege Practice Writ (#36: tomorrow's Daily Siege with the starter hero at Lv.30, no rewards; "Practice tomorrow" on the Daily Siege card) pass `test_package_45e_items` and PlayMode `Bag_RetrainPickerAndSiegePractice` (screenshots 161–162). Also fixed: PvP march ids collided when one player attacked two castles in the same second. **Fifth pass (2026-12-12):** 32 of 40 are live. Mentor Summon Token (#6: the hero borrowed from a Guildmate through Hero Lending fights beside the castle's hero in one Daily Siege run; "Mentor" button on the Daily Siege card; only heroes with a battle Ultimate can join) passes `test_package_45f_items` (screenshot 163). The Campaign path of this token is not built. Not built: the other 8 catalog items (they need a design value, moderation review, art, or a system not built yet: see `needs` in `signature_items.ts`), a web shop page and payment provider. **Update (2026-12-14):** the web shop page is built (`Code/web`): the player types the Top-up ID shown in Shop > Gems, sees their castle name before paying, picks a Gems pack and pays; the web server signs the order and calls `web_topup_paid`, and the player taps Add in the game. Server: `web_shop_catalog`, `web_topup_lookup`, and `shop_view.web` (Top-up ID and unclaimed orders). Only a local test payment page exists: **the payment provider is the owner's choice and is not connected.** `test_package_51_webshop` passes.
  - **Update (2026-12-14, not ticked):** the last 8 catalog items are live on the local server (`items_final.ts`, `test_package_45g_items`) with client pickers, the Bounty tab and the King's Royal Marks in the Royal Court. Unity not yet run.

- [ ] **46. Platform and Kingdom health** (F, Ops + Client). Steam, cross-play and cross-save, migration, Kingdom merges, and infrastructure scaling as realm populations warrant.
  - **Depends on** Mobile production stability and sufficient population.
  - **Pass when** Prove Steam sign-in, cross-save and cross-play; rehearse migration and merge with rollback; load-test scaling before moving production data.
  - **Status (2026-12-11, local server and Unity Editor only; not ticked):**
    - **Kingdom overflow:** new players join the open Kingdom. When its Starter Lands are full, or a GM cap (`gm_kingdoms`) is reached, the next Kingdom opens.
    - **Per Kingdom:** castles, tiles, marches, Throne War, Central Wonder, Royal Court, Chronicle, leaderboards and the weekly Fortress War. Guilds and PvP stay inside one Kingdom.
    - **Migration:** the Border Charter (`kingdom_migrate`) moves a castle to another Kingdom. The limits are placeholder defaults for design to confirm: up to 5,000,000 Might, 7 days in a Kingdom, 30 days between moves, no Guild, no marches out. GMs can change them.
    - **Merges:** a GM merge (`gm_kingdom_merge`) runs in batches with a dry run and records every move; `gm_kingdom_merge_rollback` puts castles and Guilds back.
    - **Cross-save:** `account_links` shows which sign-ins an account has, and the client can link and sign in with Steam (`LinkSteamAsync`, `SignInWithSteamAsync`). Cross-play needs no extra server code: every platform talks to the same server.
    - **Client:** a "Kingdoms" tool lists the Kingdoms and moves the castle, and the overview names the Kingdom.
    - **Load test:** `load_test_kingdoms.mjs`; 300 simultaneous sign-ups and 3,600 read calls ran on the local server without errors.
    - **Tests:** `test_package_46_kingdoms`, `test_package_46_migration`, and the PlayMode test `Kingdoms_ListAndBorderCharter`.
    - **Still not proven:** Steam sign-in on a real Steam build (needs a Steam app id, the publisher key and the Steamworks SDK), cross-play on PC, a production-like merge rehearsal, and load tests on staging hardware. There is no Kingdom-wide chat in the game yet, so there is nothing to split.

- [ ] **47. Guild Credits and Guild Shop** (E, Economy + Server). Capped contribution rewards and redemption history.
  - **Depends on** Stable Guild Help and rallies.
  - **Pass when** Award capped Guild Credits once per qualifying contribution. Verify shop balances, history and idempotent redemption.

- [ ] **48. Royal appointment schedule** (E, Game Design + Server). Applications, officer permissions, and timed buffs after Throne War validation.
  - **Depends on** Validated Throne War and timed buffs.
  - **Pass when** Apply in two time zones, reject overlapping bookings, expire buffs on time and clear unstarted appointments on reign change.

## 5. Build, test, and release workflow

1. **Prepare the project.** Pin Unity, the Nakama Unity SDK, Node dependencies and Compose images. Establish shared data contracts, stable content IDs and a migration policy. Keep deployment secrets outside the project and use separate local, staging and production environments.
2. **Build in playable slices.** For each package, deliver data and assets, server behavior, client states, localization keys, telemetry, and player feedback together. Record the owner, dependency, build version, test evidence and open defects in the sprint tracker.
3. **Test at the right level.** Test timers, pricing and combat rules at the unit level; verify storage and reward transactions in integration tests; run phone E2E for gameplay and multi-account E2E for Guilds and events. Cover permission boundaries, disconnects, simultaneous actions and retries. Use staged releases for migrations and version compatibility.
4. **Run release gates.** QA signs off the acceptance cases and device matrix. Ops signs off monitoring, alert ownership, backup/restore and rollback. Product signs off economy, availability, store readiness and localization. Stop rollout on progression loss, duplicated currency or troops, incorrect settlement, or critical stability regressions.
5. **Operate after release.** Review crash and disconnect rates, progression failures, economy sources/sinks, Guild activity and event settlement. Track tutorial completion, retention and Daily Siege engagement as design targets, with production thresholds set from soft-launch evidence. Verify remote-config changes in staging before release and assign an owner for each live event.

## 6. Reproduce the existing prototype

- [Starter setup and source layout](Code/README.md)
- [Server RPC registrations](Code/server/src/main.ts)
- [Backend E2E suite](Code/server/test_e2e.mjs)
- [Unity scene builder](Code/client/Assets/Editor/CrownOfDynastiesSceneSetup.cs)

Use the local Compose setup and server build, then run `node Code/server/test_e2e.mjs` from this project directory against an isolated local account and database. Reproduce the Unity scene in a configured Unity project and record editor and phone outcomes separately. The backend suite provides prototype evidence only; close milestones using the gates above.
