# Command: New Screen Mockup — Standard Kit Template

Use: for ANY new screen mockup (Campaign, Heroes, Hero Detail, Bag, Guild, Shop, Settings, etc.). Attach the approved City HUD mockup `Assets/UI-V2/CITY_HUD_v3_approved.png` (or the latest approved page of the same kit) as the style reference, fill the `{{ }}` slots, paste into Google Flow / Gemini image edit.

Rules of record: _CrownofDynasties.md §22 (22.2 anchors, 22.3 tokens, 22.4 mandatory HUD, 22.5 forbidden patterns, 22.6 screen inventory). §22 wins on conflict. Do not edit the design docs from here. For implementation in code use `ui-kit-standard.md`; this file is mockups only.

---

IMAGE-ONLY PROMPT TEMPLATE

```
Create one landscape 16:9 mobile-game UI mockup for the "{{SCREEN_NAME}}" screen of Crown of Dynasties, matching the attached approved mockup exactly in art style, palette, frame language and HUD components.

Palette and type: obsidian #0E1116 panels, warm gold #D4AF37 frames, cream #F0E6D2 labels; red #D64545 only for alerts. One frame language: dark navy bevelled panels, 2px gold borders. Author at 1920x1080 with a 48px safe margin; headers at least 34px, body at least 24px, labels at least 26px, numbers at least 28px. English labels.

TOP BAR (same components as the reference):
- Left: back chevron and the page title "{{SCREEN_NAME}}".
- Under the title: one horizontal tab row "{{TABS}}"; active tab "{{ACTIVE_TAB}}" with a gold underline. Use "NONE" if this screen has no tabs.
- Right: the five resource counters (food, wood, stone, gold, gems) with the gold "+" on gems; meta row "VIP 12 · K-104 · 20:15" with clock and settings gear.

MAIN CONTENT:
{{LAYOUT}}  (describe blocks only: banner, card grid, list, right detail panel, etc.)

PERSISTENT CHAT (never removed, never relocated):
- Standard screens: bottom-left above the dock — a navy panel with a 2px warm gold border, two guild preview lines, and a red unread pill "3" at its top-right, max width 30% of the screen. Reserve space so it covers no interactive element.
- Badge-only 96x96 button at the same anchor is allowed ONLY on battle, siege, dialogue, immersive screens, and full-bleed hero detail/showcase.
- This screen is: {{standard | immersive}}.

DOCK (same components): bottom-right dock with CAMPAIGN, HEROES, BAG, GUILD, SHOP and the round gold button reading "{{ROUND_BUTTON}}" (CITY on menu and world screens; on the City screen it reads WORLD). Active item "{{DOCK_ACTIVE}}" is filled gold; all others outlined.

HUD EXTRAS for this screen: {{EXTRA_HUD}}  (e.g. "MARCH 3/5 pill directly right of the chat on the same baseline; quest tracker bottom-center; minimap bottom-right" — or "none").

BADGES: at most two red alert badges outside the chat; the chat unread pill is exempt from that limit.

FORBIDDEN: chat hidden or relocated; badge-only on a standard screen; more than two alert badges; duplicate labels; a second navigation group; mixed icon kits; unlabeled bars; text baked into artwork; stray artifact captions ("Player profile", "Profile avatar"); any interactive element inside the 48px margin; any content covered by the chat strip.
```

---

FILL-IN CHEATSHEET

| Screen | Tabs | Dock active | Round button | Chat state | Extra HUD |
|---|---|---|---|---|---|
| Campaign | CHAPTERS / STAGES | CAMPAIGN | CITY | standard | progress bar, stage nodes |
| Heroes | ALL / TANK / DPS / SUPPORT | HEROES | CITY | standard | roster grid, power sort |
| Hero Detail | NONE | HEROES | CITY | **badge-only** (full-bleed) | stats, skills, gear slots |
| Bag | ALL / RESOURCES / SPEEDUPS / EQUIPMENT / CONSUMABLES / CHESTS / OTHER | BAG | CITY | standard | grid + ITEM DETAILS panel |
| Guild | MEMBERS / TECH / TERRITORY / HELP | GUILD | CITY | standard | roster, alliance tag [MJK] |
| Shop | RECOMMENDED / HOT DEALS / SPEEDUPS / RESOURCES / SPECIALS / VIP STORE | SHOP | CITY | standard | bundle banner + card grid |
| World | NONE | none (map) | CITY | standard | zoom, coordinate jump, march routes, minimap |
| City | NONE | none | **WORLD** | standard | profile plate, buildings, march slots |

Round button rule: it names the screen you go to. City screen → "WORLD"; every menu/world screen → "CITY".

---

ACCEPTANCE CHECKLIST

- Top bar identical: back + title, one tab row, resource strip, "VIP 12 · K-104 · 20:15" + gear.
- Chat present at the bottom-left anchor in the correct state for this screen; unread pill "3"; no interactive content covered.
- Dock identical with correct active item; round button label matches the rule.
- At most two non-chat red badges; promo tags (-20%, HOT, DAILY) are not alert badges.
- Type sizes meet 34/24/26/28; 48px margin respected; all card last rows fully visible above the margin.
- One frame language; no duplicate labels; no artifact captions; no mixed icons.
- All button labels are real words (no gibberish/typos).

EXAMPLE — BAG (filled template)

```
Create one landscape 16:9 mobile-game UI mockup for the "BAG" screen of Crown of Dynasties, matching the attached approved mockup exactly in art style, palette, frame language and HUD components.

Palette and type: obsidian #0E1116 panels, warm gold #D4AF37 frames, cream #F0E6D2 labels; red #D64545 only for alerts. One frame language: dark navy bevelled panels, 2px gold borders. Author at 1920x1080 with a 48px safe margin; headers at least 34px, body at least 24px, labels at least 26px, numbers at least 28px. English labels.

TOP BAR:
- Left: back chevron, title "BAG", and a capacity counter "142 / 300" beside the title with a small bag icon.
- Under the title: one horizontal tab row "ALL - RESOURCES - SPEEDUPS - EQUIPMENT - CONSUMABLES - CHESTS - OTHER"; active tab "ALL" with a gold underline; other tabs muted cream.
- Right: five resource counters (food 14.2M, wood 18.6M, stone 9.4M, gold 5.1M, gems 24,500) with the gold "+" on gems; meta row "VIP 12 - K-104 - 20:15" with clock and settings gear.

MAIN CONTENT:
- Left two-thirds: inventory grid, 4 columns and 4 visible rows, navy item tiles with thin gold borders, each with item icon, rarity frame (green/blue/purple/gold), item name and stack count. Use real item names: 8-HOUR SPEEDUP (selected, gold glow border, x38), 1-HOUR SPEEDUP (x120), 500K WOOD PACK (x6), 500K STONE PACK (x4), PEACE SHIELD 8H (x2), ATTACK BOOST 20% (x5), GOLDEN KEY (x9), RARE BOOST SCROLL (x3), ENCHANTED KEY (x2), STAMINA POTION (x11), HERO XP (x14), IRON ORE (x120), RESOURCE CHEST (x7), EPIC CHEST (x2), VIP POINT VOUCHER (x3), STEEL BREASTPLATE (x1). The grid scrolls; its bottom row stays fully visible above the 48px margin and above the chat strip.
- Right third: ITEM DETAILS panel in the same navy/gold frame: title "ITEM DETAILS", large item icon, name "8-HOUR SPEEDUP", an "EPIC" rarity chip, "OWNED: 38", description "Reduces the remaining time of any construction, research, or troop training by 8 hours.", and two gold buttons "USE" and "USE MULTIPLE" with a small quantity selector.

PERSISTENT CHAT (never removed, never relocated):
- Standard screen: bottom-left above the dock - a navy panel with a 2px warm gold border, two guild preview lines, and a red unread pill "3" at its top-right, max width 30% of the screen. The inventory grid ends above this strip; no item card is covered.

DOCK: bottom-right dock with CAMPAIGN, HEROES, BAG (active, filled gold), GUILD, SHOP and the round gold button reading "CITY" with a castle icon.

HUD EXTRAS: none (Bag has no march slots, quest bar or minimap).

BADGES: no alert badges outside the chat except the chat unread pill "3".

FORBIDDEN: chat hidden or relocated; badge-only chat; more than two alert badges; duplicate labels; a second navigation group; mixed icon kits; unlabeled bars; text baked into artwork; stray artifact captions; elements inside the 48px margin; item cards covered by the chat strip; gibberish item names.
```

NOTES

- If a rule regresses, run a fix pass with ONE rule per pass and quote the failed rule verbatim (same pattern as `revise-city-hud-mockup.md` / `world-map-mockup.md` fix passes). Do not regenerate everything.
- Do not tell the generator to "zoom out" or "shrink" an existing image to change density; generate the target screen from the template instead.
- After approval, save as `Assets/UI-V2/<SCREEN>_v1_approved.png` and add it to the §22 intro canonical reference list in both _CrownofDynasties.md and _CrownofDynasties_id.md.
