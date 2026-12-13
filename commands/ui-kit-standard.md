# Command: UI Kit Standard v1

Use: paste the prompt below into a coding agent working in this folder (repo root), or point a custom command/skill at this file. Scope: structural conformance to design §22 in the Unity client and Nakama server. Placeholder code-drawn art is acceptable; this is not a final-art task.

---

ROLE: You are implementing "UI Kit Standard v1" in the Crown of Dynasties Unity client (Code/client) and Nakama server (Code/server). Placeholder code-drawn art is fine; this task is structure, tokens, and layout conformance, not final art.

READ FIRST (source of truth):
- _CrownofDynasties.md §5 (UI & HUD policy) and §22 (22.1 components/states, 22.2 grid/type/safe area, 22.3 tokens, 22.4 mandatory HUD elements, 22.5 forbidden patterns, 22.6 screen inventory, 22.7 enforcement, 22.8 nation differentiation).
- _CrownofDynasties_id.md mirrors the same rules.
- plan.md packages 20 (nation select) and 27 (mobile/kit gate).
Do not edit the design docs. If code and §22 conflict, §22 wins.

CONTEXT:
- UI is built in code at 1920x1080: Assets/Scripts/UI/UIKit.cs (colors, helpers), HudArt*.cs (drawn sprites), Map/KingdomScreen.DesignHud.cs (HUD frame), UI/NationSelectUI.cs (5 nation buttons), UI/Loc.cs (EN->ID strings).
- Server Wonder: Code/server/src/throne.ts; WONDER_FORMS currently only indonesia/malaysia.

TASKS

1) One kit - tokens
- Add Assets/Scripts/UI/UITheme.cs as the only token source: Surface #0E1116, Frame #D4AF37, Text #F0E6D2, TextMuted (cream 70%), TextDisabled (40%), Alert #D64545, and nation accents indonesia #C0392B, malaysia #2B5D9B, china #2E7D5B, japan #3F4E8C, germany #8FA0B3. Rarity colors stay as defined in §5.
- Point UIKit and HudArt at UITheme; remove duplicated hard-coded copies of these tokens. Shared-token visuals must not change.
- No screen-local frame/button/font styles. Styling goes through UIKit/HudArt/UITheme; MockupStyler and NoAutoStyle remain the only escape hatches.

2) HUD conformance - KingdomScreen.DesignHud.cs (+ Wars/City partials where needed)
- Fix the round dock button: in City it must read "WORLD MAP" and open the world view; in World it reads "CITY". Remove the constant "CITY" label defect.
- Mandatory elements (§22.4): one profile plate (portrait, name, Might/power, VIP, alliance tag - add the alliance slot if missing); time + server/kingdom id + Settings entry; resources with caps and production timers; building level plates and production/upgrade bubbles in the City; march/troop slots; at most two alert/CTA badges across the HUD.
- Persistent chat on every screen (§22.2): one shared chat widget anchored bottom-left above the dock, with march/troop slots directly to its right on the same baseline. Standard screens show a two-line preview plus unread count badge; battle, siege, dialogue, full-bleed hero detail/showcase, and other immersive screens collapse it to a badge-only button at the same anchor. It is never removed or relocated, the unread count is exempt from the two-alert limit, and tapping it opens the chat overlay and returns to the same screen.
- Type minimums at 1080p: headers >=34, body >=24, labels >=26, numbers >=28; tap targets >=96x96. Raise the current 26px numeric labels to the standard.
- Remove forbidden patterns (§22.5): duplicate labels, two nav groups, mixed icon kits, unlabeled buff/status bars, text baked into sprites.

3) Nation select - UI/NationSelectUI.cs (+ new subview)
- Rebuild as a fixed-layout card grid for all five nations. Each card: starter hero portrait + name + role, castle identity preview (skin/banners/crest on the shared castle), crest, nation name + one-line tagline (EN/ID via Loc).
- On choose, swap exactly three theme tokens: crest sprite, header banner motif, accent hue. No per-nation panels, frames, fonts, or layouts.
- Key art, backdrop, and hero-trio art are optional; use the shared backdrop placeholder.
- Keep ChooseNationAsync and the nation ids (indonesia...germany) unchanged.

4) Wonder theming - server/src/throne.ts + map client
- Extend WONDER_FORMS to all five nations (label strings only; no gameplay change).
- Client renders the Wonder with the shared model + winner castle skin, banners, crest, and accent. Never per-nation architecture meshes.
- Keep RPC contracts and existing nation fields; no schema changes.

5) Localization - UI/Loc.cs
- Add EN + ID strings for every new label, tooltip, and nation tagline. No baked text.

6) Verify + evidence
- node Code/server/test_milestone_c_throne.mjs and node Code/server/test_package_27_mobile.mjs pass.
- Unity EditMode + PlayMode green. Extend Tests/PlayMode/KingdomMapFlowTests.cs with: round button context switch, <=2 alert badges, nation token swap, chat unread badge, and chat widget present on every screen (preview or badge-only state).
- Update plan.md package 16/20/27 status notes only when tests are green; do not touch §5/§22.

CONSTRAINTS
- No per-nation UI skins, architecture meshes, or new fonts.
- Do not rename RPCs or nation ids.
- Keep the 1920x1080 reference layout and 48px safe margin; no interactive element outside it.
- Placeholder art is acceptable; do not import paid assets.

DEFINITION OF DONE
- One token source, zero screen-local styles.
- City HUD passes §22.4 and §22.5 on the phone-format scene.
- Nation select: five cards, same components; only starter hero, castle identity, crest, and accent hue differ.
- Wonder takes the winner's theme via tokens on the shared model.
- EN/ID strings complete; server and Unity tests green; plan.md status updated with evidence.
