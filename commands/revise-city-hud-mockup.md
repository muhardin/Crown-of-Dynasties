# Command: Revise City HUD Mockup v3 (chat-on-top conformance)

Use: paste the prompt below into an image-editing agent (ImageGen image-to-image, or any design agent with image tools) working in this folder. Scope: revise the existing HUD mockup to pass the §22 review gate. This is a mockup-conformance task, not a code task and not a final-art task.

Source image: the latest working City HUD mockup (the two-line guild chat strip anchored bottom-left above the dock). The earlier base is kept at `Assets/UI-V2/gambar_67b4c6a9.jpg`.

Approved result: `Assets/UI-V2/CITY_HUD_v3_approved.png` passes §22 and is referenced from the §22 intro as the canonical kit-conformant mockup.

---

ROLE: You are revising one already-approved-in-style Crown of Dynasties City HUD mockup so it passes the UI Kit Standard review gate. Keep the scene, art style, palette, and typography; change only what is listed below. Every change maps to a rule in design §22, and §22 wins over the existing image.

READ FIRST (source of truth):
- _CrownofDynasties.md §22.2 (grid, type, safe area, persistent chat bullet), §22.3 (tokens), §22.4 (mandatory HUD elements), §22.5 (forbidden patterns), §22.8 (nation differentiation).
- _CrownofDynasties_id.md mirrors the same rules.
- Do not edit the design docs.

CURRENT STATE (what the source image shows):
- Top-left profile plate: portrait, MIGHT 24,580,200, COMMANDER VALEN, VIP 12, two unlabeled bars (orange/green).
- Bottom-left above the dock: chat strip with two guild lines, a collapse chevron, and no unread badge.
- Top-right: five resources; event chips "Kingdom War", "Kingdom War", "7-Day Festival", plus a calendar icon.
- Bottom-center: quest tracker. Bottom-right: circular minimap. Bottom dock: mail, reports, alliance, CAMPAIGN, HEROES, BAG, GUILD, SHOP, and a round CITY button.
- Red badges visible at: one Kingdom War chip ("2"), the second Kingdom War chip, the Heroes dock icon, and the alliance icon (4 total).

TASKS (exact edits; do not invent extra changes)

1) Duplicate labels (§22.5)
- Merge the two "Kingdom War" chips into ONE chip labeled "KINGDOM WAR" with a red count badge "2". Keep "7-DAY FESTIVAL" as-is. No duplicate feature labels anywhere.

2) Alert badge budget (§22.4, §22.5)
- At most TWO non-chat red alert/CTA badges across the whole HUD. Keep the Kingdom War "2" and the Heroes dot; remove the red dots on the second chip, the alliance icon, and any other extras. The chat unread pill from task 4 is exempt and is counted separately.

3) Round dock slot (§22.4, §22.5)
- The round gold dock button at the far right must read "WORLD" with a globe/map icon (it opens the World Map). "CITY" while on the City screen is a forbidden dead slot.

4) Persistent chat widget (§22.2)
- Keep the chat strip anchored bottom-left above the dock (do not move it); it must remain always visible on this screen.
- Show a two-line preview (keep the two guild lines as-is) and add an unread pill in the top-right corner of the strip: solid #D64545, white count "3", fully rounded, vertical padding matching the pill, cap formatting "99+".
- Remove the collapse chevron; the entire strip is one tap target that opens the chat overlay.
- Strip spec at 1920 reference: max width 30% (≈576 px), min width 24% (≈460 px), height 84–96 px, 16–24 px above the dock, 48 px safe margin. Text lines ≥24 px, truncated with an ellipsis rather than wrapping to a third line. Background #0E1116 at ~92% opacity, 2 px #D4AF37 border, cream #F0E6D2 text. It must not cover the march slot, the quest tracker (keep a 24 px gap to the centered quest bar), or primary controls; idle opacity may drop to 90%.

5) Profile plate completion (§22.4, §22.5)
- Label the two bars: "STAMINA" (orange) and "ENERGY" (green), or remove them if unlabeled semantics cannot be shown. Unlabeled status bars are forbidden.
- Add an alliance tag chip (e.g., "[MJK]") next to or under "COMMANDER VALEN". Keep portrait, name, Might, and VIP.

6) Top bar completion (§22.4)
- Add time ("20:15"), kingdom/server id ("K-104"), and a Settings gear entry in one clean row at the top-right near the resources. They must not collide with the resource counters or the event chips.

7) Leftovers
- Do not change: castle and environment art, resource icons and values, minimap, quest tracker position, dock icons other than the round slot, fonts, palette, and composition.

8) Second output — immersive state (§22.2)
- Generate a second image from the same base: identical scene, but the chat strip collapses to a badge-only button at the same bottom-left anchor — a 96×96 rounded button with the chat glyph and the #D64545 unread pill "3", no preview lines. This represents battle/siege/dialogue and full-bleed hero detail screens.

DELIVERABLES
- `Assets/UI-V2/CITY_HUD_v3_standard.png` — the corrected standard-screen mockup.
- `Assets/UI-V2/CITY_HUD_v3_immersive.png` — the badge-only state.
- Both 16:9 at 2560x1440 (or the source resolution), full landscape HUD, same art as the source.
- Reply with a short edit report: table of each task (1–8), what changed, and the §22 reference. No other files.

ACCEPTANCE CHECKLIST
- Exactly one "KINGDOM WAR" chip; zero duplicate labels.
- Round dock slot reads "WORLD" with a map/globe icon.
- ≤2 non-chat red badges; chat unread pill "3" present and exempt.
- Chat strip: two lines, no chevron, bottom-left above the dock, within width/height/margin limits, does not cover the march slot or the quest tracker.
- Profile has alliance tag and labeled (or removed) bars.
- Time, kingdom id, and Settings entry present at top-right without collision.
- Standard and immersive images both delivered; scene art otherwise unchanged.

CONSTRAINTS
- Mockup only: no Unity code, no scenes, no prefabs, no design-doc edits.
- English labels in the mockup (localization is handled in code, not in art).
- No new feature chips, no nation-specific frames or motifs, no extra nav groups, no mixed icon kits.
- Keep the one frame language: navy bevelled panels, gold borders, cream labels.
- Do not import or re-render the castle; preserve the source art exactly outside the edited regions.

---

PART B - IMAGE-ONLY PROMPT (No Agent)

Use this block when the work goes to an external image generator (Google Flow, Gemini image edit, etc.). Attach the source mockup and paste:

```
Edit this mobile 4X strategy game "Crown of Dynasties" City HUD mockup. Keep the entire painted castle scene, terrain, buildings, lighting, palette, building name plates, minimap, quest tracker, resource icons and values, dock icons, fonts and composition EXACTLY as they are. Only apply these fixes:

1) Top-right event chips: the image shows two identical "Kingdom War" chips. Replace them with ONE chip labeled "KINGDOM WAR" with a crossed-swords icon and a small round red badge showing "2". Keep the "7-DAY FESTIVAL" gift chip and the calendar icon after it. No duplicate labels anywhere.

2) Red notification badges: keep only TWO red alert badges outside the chat - the "2" badge on the Kingdom War chip and the red dot on the HEROES dock icon. Remove every other red dot (on the second war chip, the festival chip, the helmet icons, the mail icon and the alliance handshake icon).

3) Bottom-right round gold dock button: it currently shows a castle icon with the label "CITY". Keep the same gold ring style and size, but change the icon to a globe / world-map icon and the label to "WORLD".

4) Bottom-left guild chat strip: keep it anchored above the dock; keep the two guild message lines, remove the collapse chevron on the right side, and add a rounded solid red (#D64545) unread pill with white count "3" in the top-right corner of the strip. The strip should read as one single tap target: dark navy panel (#0E1116), 2px warm gold border (#D4AF37), cream text (#F0E6D2), two lines max with ellipsis, max width 30% of the screen so it stays clear of the centered quest tracker.

5) Top-left commander plate: keep the portrait, "MIGHT 24,580,200", "COMMANDER VALEN" and "VIP 12". Add small gold uppercase labels for the two bars: "STAMINA" on the orange bar and "ENERGY" on the green bar. Add a small dark alliance tag chip "[MJK]" next to the name.

6) Top-right area near the resources: add one compact row with a small clock icon and "20:15", a kingdom id "K-104", and a settings gear icon. Space it so it does not overlap the resource counters or the event chips.

Do not add any other elements, chips, text or UI. Do not change the art style, lighting or camera. The result must look like the same image, only with these corrections.
```

Second image (immersive state), based on the corrected result:

```
Using the corrected Crown of Dynasties City HUD image as reference, create one variant: identical scene, art and HUD, but replace the bottom-left two-line guild chat strip with a single 96x96 rounded navy button with a warm gold border, containing only a chat bubble icon and a solid red (#D64545) unread badge "3" at its top-right corner. Same anchor position, no preview text. Change nothing else.
```

---

PART C - ADD MISSING HUD COMPONENTS (IMAGE-ONLY, second pass)

Attach the corrected mockup from PART B, then paste:

```
Edit this Crown of Dynasties City HUD mockup. Keep the scene, art, palette, fonts, chat strip, quest tracker, minimap, event chips and dock EXACTLY as they are. Add the following small HUD components in the same navy-and-gold frame language (dark navy #0E1116 panels, 2px warm gold #D4AF37 borders, cream #F0E6D2 text):

1) March/troop slot indicator: bottom-left, directly to the right of the chat strip on the same baseline, separated by a 16-24 px gap. A compact dark navy pill with a small marching boots/flag icon and the text "MARCH 0/5" in cream, plus a thin gold border. Same height as the chat strip, inside the 48px safe margin, and at least 24 px clear of the centered quest tracker.

2) Top meta row: at the top-right, under or beside the resource counters, add one compact row: a small clock icon with "20:15", a separator dot, "K-104", and a settings gear icon. Small caps, cream text, no panel - keep it light so it does not compete with the resources or event chips.

3) Alliance tag: inside the top-left commander plate, add a small dark navy chip with gold text "[MJK]" directly next to or under "COMMANDER VALEN". Keep the portrait, Might and VIP unchanged.

4) Status bar labels: put small gold uppercase labels on the two bars under the commander name - "STAMINA" for the orange bar and "ENERGY" for the green bar.

5) Active buffs row: directly below the commander plate, add a row of two small square buff icons, each in a dark navy gold-bordered tile, with a short label and countdown: "ATK +20%  12:40" and "SPD +15%  08:12". Small, readable, aligned with the profile plate width.

6) Event countdown: under the "KINGDOM WAR" chip add a tiny centered text "2d 04h".

7) Alliance help: on the handshake/help icon in the bottom dock, show a small red count badge "5". To keep the badge budget, the only red alert badges outside the chat must remain TWO in total - if the help badge is shown, remove the red dot from the HEROES icon and keep the "2" on the Kingdom War chip.

Do not remove or move the chat strip. Do not add any other panels, rails, buttons or text. Keep the round dock button reading "WORLD" (change "CITY" to "WORLD" with a globe icon if it is still wrong). Keep the 48px safe margin and the 1920x1080 reference layout. The result must look like the same image with only these small additions.
```

---

PART D - POLISH PASS + IMMERSIVE STATE (IMAGE-ONLY, final)

Attach the updated mockup (post PART C), then paste prompt 1. Use prompt 2 on the polished result.

Prompt 1 - type sizes and MARCH icon:

```
Edit this Crown of Dynasties City HUD mockup. Keep the entire scene, art, palette, layout and every existing component exactly as they are. Only apply these polish fixes:

1) Increase the small HUD text sizes so labels meet the 1920x1080 minimums (labels at least 26px, numbers at least 28px, body at least 24px): the top-right meta row "20:15 - K-104" with its clock and settings gear, the two buff tiles under the commander plate ("ATK +20%  12:40" and "SPD +15%  08:12"), and the bottom-left "MARCH 0/5" pill. Enlarge the text and slightly grow their containers as needed, keeping the dark navy fill, thin warm gold border and cream text, at the same anchor positions, inside the safe margin.

2) Change the icon inside the "MARCH 0/5" pill from crossed swords to a marching boots or small flag icon, so it no longer duplicates the Campaign crossed-swords dock icon.

3) Change nothing else: keep the profile plate, the two labeled STAMINA/ENERGY bars, the "[MJK]" tag, the bottom-left chat strip with the red unread pill "3" and no chevron, the resource counters, the single "KINGDOM WAR" chip with badge "2" and "2d 04h" countdown, the "7-DAY FESTIVAL" chip, the calendar icon, the quest tracker, the minimap, the dock with the Help badge "5", and the round "WORLD" globe button. Red alert badges outside the chat must remain exactly two (War "2" and Help "5"). Do not add or remove any components. Result must look like the same image with only these polish changes.
```

Prompt 2 - immersive badge-only state:

```
Using this corrected Crown of Dynasties City HUD mockup as reference, create one variant for battle and siege screens: identical scene, art and HUD, but replace the bottom-left two-line guild chat strip with a single rounded 96x96 navy button with a 2px warm gold border, a chat bubble icon centered, and a solid red (#D64545) unread badge "3" with white text at its top-right corner. Same anchor position directly above the dock, no preview text. Change nothing else.
```

---

PART E - SINGLE-PASS COMPLETE PROMPT (bottom-left chat, all fixes + additions)

Use when a fresh generation loses earlier fixes. Attach the latest working mockup and paste once:

```
Edit this Crown of Dynasties mobile 4X City HUD mockup to the professional UI standard. Keep the entire painted scene, terrain, castles, marching armies, hero portrait markers, route arrows, building art, minimap, quest tracker, resource icons and values, dock icons, coordinate readout "X: 542, Y: 819", and the navy/gold/cream art style EXACTLY as they are. Apply only these UI fixes and additions:

1) Event chips (top-right): the image has two identical "Kingdom War" chips. Replace them with ONE chip labeled "KINGDOM WAR" (crossed-swords icon) with a small round red badge "2" at its top-right, and a tiny countdown "2d 04h" centered under the label. Keep the "7-DAY FESTIVAL" gift chip and the calendar icon after it. No duplicate labels.

2) Red alert badges: outside the chat there may be only TWO red badges in total - the "2" on the Kingdom War chip and a red count "5" on the handshake/help icon in the bottom dock. Remove every other red dot (second war chip helmet, first war chip helmet, festival gift, Heroes helmet). The chat unread pill is separate and does not count.

3) Round dock button (bottom-right): change the castle icon and label "CITY" to a globe/world-map icon and the label "WORLD". Keep the same gold ring style and size.

4) Chat widget (bottom-left): keep it anchored above the dock with the two guild message lines. Remove the collapse chevron (the whole strip is one tap target). Add a rounded solid red (#D64545) unread pill with white count "3" in the top-right corner of the strip. Style: dark navy (#0E1116) panel, 2px warm gold (#D4AF37) border, cream (#F0E6D2) text, two lines max with ellipsis, max width 30% of the screen so it stays clear of the centered quest tracker.

5) March slot: add a compact dark navy pill directly to the RIGHT of the chat strip on the same baseline, separated by about 20px, with a marching boots/flag icon and cream text "MARCH 0/5", thin gold border, same height as the chat strip, at least 24px clear of the quest tracker.

6) Profile plate (top-left): keep portrait, "MIGHT: 24,580,200", "COMMANDER VALEN" and "VIP 12". Add a small dark navy chip with gold text "[MJK]" next to or under the name. Add small gold uppercase labels on the two bars: "STAMINA" (orange) and "ENERGY" (green).

7) Active buffs: directly below the profile plate add two small dark navy gold-bordered tiles with label and countdown: "ATK +20%  12:40" and "SPD +15%  08:12".

8) Top meta row (top-right, under the resources): add one compact row with a small clock icon and "20:15", a separator dot, "K-104", and a settings gear icon. Keep it light so it does not compete with the resources or event chips.

9) Type sizes: enlarge all small HUD text to the 1920x1080 minimums - labels at least 26px, numbers at least 28px, body at least 24px (roughly 37/40/34px at this image's 2720px width): the meta row, buff tiles, MARCH pill, event countdown, chat lines and bar labels. Grow their containers slightly as needed, same anchors, inside the 48px safe margin.

Do not add any other panels, rails, buttons, chips or text. Do not move the chat strip, the quest tracker, the minimap or the dock. Keep one frame language: dark navy bevelled panels, warm gold borders, cream labels. The result must look like the same image with only these corrections, at professional mobile-game HUD quality.
```
