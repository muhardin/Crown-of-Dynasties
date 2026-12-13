# Command: World Map Mockup (same UI kit)

Use: paste the prompt below into an image generator (Google Flow, Gemini image edit, etc.) and attach the approved City HUD mockup as the style reference.

Reference image: `Assets/UI-V2/CITY_HUD_v3_approved.png`.
Rules of record: _CrownofDynasties.md §22 (22.2 anchors, 22.3 tokens, 22.4 mandatory HUD, 22.5 forbidden patterns, 22.6 screen inventory - World Map row, 22.8 nation differentiation). §22 wins on conflict. Do not edit the design docs.

---

IMAGE-ONLY PROMPT

```
Create one landscape 16:9 mobile-game UI mockup for the "World Map" screen of Crown of Dynasties, matching the attached City HUD mockup exactly in art style, palette, frame language and HUD components. Scene: a richly painted strategic world map - a large continent with coastline, rivers, forests, mountain ranges, roads, several kingdom cities with stone walls, farmland, an ornate golden Wonder at the center, scattered camps, ruins and resource nodes, subtle territory borders and soft fog at the far edges. Painted, semi-realistic 4X style, same lighting as the City reference.

Reuse these HUD elements from the reference, identical in design:
- Top-left: the same profile plate - portrait, "MIGHT: 24,580,200", "COMMANDER VALEN", gold "[MJK]" chip, "VIP 12", labeled STAMINA (orange) and ENERGY (green) bars, and the two buff tiles "ATK +20% 12:40" and "SPD +15% 08:12".
- Top-right: the same five resource counters plus the gold "+" button, the compact meta row "20:15 - K-104" with clock and settings gear, and the event chips: ONE "KINGDOM WAR" chip with a red "2" badge and "2d 04h" countdown, the "7-DAY FESTIVAL" gift chip, and the calendar icon with NO red dot.
- Bottom-left: the same two-line guild chat strip anchored above the dock with the red unread pill "3" at its top-right, and the coordinate readout pill "X: 542, Y: 819" directly above it.
- Right of the chat strip, same baseline: a "MARCH 3/5" pill with a small flag icon (active marches state).
- Bottom-center above the dock: the same quest tracker bar, text "Quest: Scout the Wonder (62%)".
- Bottom-right: the same circular minimap, and the round gold dock button now reading "CITY" with a castle icon (it returns to the city from this screen).
- Bottom dock: the same icons - mail, scroll/reports, handshake Help with red count "5", CAMPAIGN, HEROES, BAG, GUILD, SHOP, and the round CITY button.

Add only these World Map controls, in the same navy-and-gold frame language:
- Vertical zoom controls on the right edge above the minimap: a round "+" button, a round "-" button, and a small "reset view" button between them.
- A coordinate jump pill near the top-right, under the event chips: two small fields "X" and "Y" with a "GO" button and a magnifier icon.
- March indicators on the map: thin gold dashed route lines with small destination flags, each with a tiny timer label like "03:12"; one friendly march in blue, one enemy march in red.
- Thin kingdom name labels with small crest icons, and one golden Wonder pin with a crown icon at the map center.
- Small red enemy camp markers and blue allied markers, consistent with the reference art.

Keep exactly two red badges outside the chat (the "2" on KINGDOM WAR and the "5" on Help); the chat unread pill "3" is separate. No duplicate labels, no second navigation group, no extra panels or rails. One frame language: dark navy bevelled panels, 2px warm gold borders, cream labels. Author at 1920x1080 with a 48px safe margin; labels at least 26px, numbers at least 28px. English labels. Do not change the art style, the HUD components, or the palette of the reference.
```

ACCEPTANCE CHECKLIST
- Same profile plate, resource bar, meta row, event chips, dock and chat strip as the approved City mockup.
- Round dock button reads "CITY" with a castle icon (context switch from World).
- World Map kit present: zoom controls, coordinate jump, march slots/indicators with timers, minimap.
- Chat bottom-left with unread pill; MARCH pill directly to its right.
- At most two non-chat red badges (War "2", Help "5").
- One frame language, 48px safe margin, no duplicate labels or extra nav groups.

NOTES
- On phone landscape, the zoom controls may collapse into a single "pinch to zoom" hint if space is tight; keep the buttons for v1.
- Nation identity stays cosmetic (crest/accent) on the map labels only; no per-nation panels.
- A badge-only chat state for battle screens is a separate image (see revise-city-hud-mockup.md PART D).
- Do not try to reach the full-map view by telling the generator to "zoom out" the existing image; the scale distort. Generate a new screen from the prompt below instead.

---

FULL MAP / GUILD TERRITORY VIEW (image-only prompt)

Attach the approved World Map mockup, then paste:

```
Create one landscape 16:9 mobile-game UI mockup of the SAME Crown of Dynasties World Map screen fully zoomed out to a full-continent overview, using the attached mockup as the exact style and HUD reference. The whole continent is visible at once: several kingdoms with thin borders, rivers, mountain ranges, forests, roads, coastlines, an ornate golden Wonder at the center, distant fog at the far map edges, and small kingdom city icons instead of detailed castles.

Guild area view: highlight the player's guild territory with a soft tinted overlay inside a clear dashed border in the guild color (deep red), containing two or three guild strongholds flying the same crest flags "[MJK]", one rally point banner, and a small legend chip at mid-left: "GUILD TERRITORY - [MJK]" with the color swatch. Show two neighboring neutral territories with thin white borders and short name labels.

Keep the same HUD exactly as the reference: profile plate top-left (remove the floating "Profile avatar" label artifact), resources + meta row "20:15 - K-104" + settings, event chips top-right with only the red "2" on KINGDOM WAR and a calendar with no dot; coordinate jump pill under the chips; zoom buttons on the right edge with a small "FULL MAP" tooltip and the "+" enabled; chat strip bottom-left with the red "3" pill and the coordinate readout above it; "MARCH 3/5" pill right of the chat; quest tracker bottom-center; minimap bottom-right now showing a rectangle viewport box; dock with mail, scroll, Help "5", CAMPAIGN, HEROES, BAG, GUILD, SHOP and the round CITY button.

Add only these full-map layers: kingdom name labels, the guild territory overlay with its dashed border and crest flags, guild fortress and rally pins, and a few small contested-zone markers. Keep exactly two red badges outside the chat; no duplicate labels, no second navigation group, no extra panels; one navy/gold/cream frame language; 48px safe margin; labels at least 26px and numbers at least 28px at 1920x1080.
```

FULL MAP ACCEPTANCE
- Whole continent readable at once; Wonder centered; fog at edges.
- Guild territory clearly highlighted (dashed border, tint, [MJK] crest flags, legend chip).
- Minimap shows a viewport rectangle instead of a point.
- Same HUD components and badge budget as the World mockup; "Profile avatar" artifact removed.
- Zoom state communicated: "FULL MAP" tooltip, "+" enabled.

FULL MAP FIX PASS (image-only, after generation)

Attach the generated full-map image, then paste:

```
Edit this Crown of Dynasties full-map World Map mockup. Only these fixes:
1) Remove the gray "Profile avatar" label chip floating over the commander plate at the top-left. The plate itself stays unchanged.
2) Remove the duplicate "VALORIA" kingdom label; keep exactly one "VALORIA" label on that kingdom.
3) Make the guild area explicit: inside the red dashed guild territory, place two or three small flags with the guild crest and "[MJK]" tag, and add a small legend chip at mid-left with a color swatch plus the text "GUILD TERRITORY - [MJK]", in the same navy/gold style.
Change nothing else: keep all other labels, the minimap viewport rectangle, FULL MAP tooltip, zoom buttons, badges (War "2", Help "5", chat "3"), chat, MARCH 3/5, quest bar, coordinate pills and dock.
```

---

FULL MAP SCALE PASS (density: room for many player cities)

Use when the full map reads as a small scene with a few castles. Attach the latest full-map image, then paste:

```
Regenerate this Crown of Dynasties full-map World Map mockup so the map feels like a large multiplayer kingdom with room for many player cities, not a small scene with a few castles. Keep the same HUD, art style, palette and layout.

- Enlarge the playable landmass: one big continent with 3-4 distinct regions, a mountain spine, rivers, lakes and several islands; sea about 40% of the map.
- Replace the few large detailed castles with MANY small city tokens: 30-50 tiny city/shield icons with level numbers (Lv 12, Lv 24) clustered in rings around the central Wonder and along roads and rivers, with open farmland and resource plots between them.
- Show player city plots as small shield/flag markers in alliance colors (blue and red); only 3-4 of them get tiny name labels, the rest are unlabeled tokens.
- Keep the guild territory overlay (dashed red border, tint, [MJK] flags, legend chip) but make it region-sized and containing about 8-10 city tokens.
- Add 3-4 chokepoint passes with stone gates between regions, and resource nodes (mines, lumber, crystal) as small icons.
- Keep the Wonder at the center as the ONLY large detailed structure; all other settlements are tokens.
- HUD unchanged: profile plate (no "Profile avatar" artifact), resources/meta/event chips with 2 badges, coordinate jump, FULL MAP tooltip + zoom buttons, chat + unread pill + MARCH 3/5, quest bar, minimap viewport rectangle, dock with CITY.
- No duplicate labels; 48px safe margin; labels at least 26px and numbers at least 28px at 1920x1080.
```

SCALE PASS ACCEPTANCE
- 30-50 city tokens visible; only the Wonder is large.
- Regions separated by passes; sea/islands present; plot density feels MMO-scale.
- Guild territory region-sized with [MJK] identity; no duplicate labels.
- HUD and badge budget unchanged.

---

GUILD AREA VIEW FIX PASS (image-only, after generation)

Use when the generated guild-area view has artifacts or missing controls. Attach the image, then paste:

```
Edit this Crown of Dynasties guild-area World Map mockup. Only these fixes:
1) Remove the gray "Player profile" label artifact at the top-left; the profile plate must show the ATK buff tile cleanly.
2) Restore the coordinate jump pill under the event chips at the top-right: two small fields "X 542" and "Y 819", a gold "GO" button and a magnifier icon, in the same navy/gold style.
3) Draw the guild territory boundary: a clear dashed deep-red border with a soft red tint enclosing the cluster of [MJK] cities; keep the legend chip "GUILD TERRITORY - [MJK]" at mid-left.
4) Ensure unique city labels: only one city labeled "VALEN - LV-30"; rename or remove the duplicate, and make sure no two castles share the same name tag.
Change nothing else: keep all other city labels, the zoom slider and +/- buttons, event chips, badges (War "2", Help "5", chat "3"), chat strip, MARCH 3/5, quest bar, minimap viewport rectangle and dock.
```

GUILD AREA FIX ACCEPTANCE
- No stray gray label artifacts; buffs fully visible.
- Coordinate jump pill present at top-right.
- Guild territory enclosed by dashed red border + tint, legend kept.
- All city name tags unique; badge budget unchanged.
