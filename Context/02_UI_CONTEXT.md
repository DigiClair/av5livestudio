# AV5LiveStudio — UI Context

This file describes WHAT the app looks like and HOW it feels to use.
It is the reference for OpenCode (build the screens) and Codex (visual QA).
Read with 05_PRODUCT_WORKFLOW (what each screen is for).

------------------------------------------------------------
## 1. Design feeling (Avenys brand direction)

The app itself is a TOOL, so its UI is calm and professional — but it must
respect Avenys taste: quiet luxury, clean, premium, uncluttered. Dark, modern,
not flashy. Think "premium creative software", not "cheap dashboard".

  - Dark theme by default (easy on the eyes for long live sessions)
  - Generous spacing, clean type, few accent colors
  - One accent color for primary actions (calm, premium — not loud)
  - No cartoon icons, no gradients-gone-wild, no clutter
  - The LIVE PREVIEW is always the visual hero of the studio screen

------------------------------------------------------------
## 2. Screen map (v1)

  A. HOME / DASHBOARD
     - Centered launcher card with app name + description
     - Three buttons: "Open Product Library", "Scripts", "Studio"
     - Pipeline stepper at top (all stages locked)
     - Settings button in top-right corner

  B. PRODUCT LIBRARY
     - List of saved Avenys products (skincare first)
     - Add / edit a product using STRUCTURED fields (not one big text box)
     - Skincare fields: name, brand, shortName, sellingPoints, ingredientHighlights,
       proofPoints, skinType, routineStep, howToUse, whoShouldUse,
       whoShouldAvoid, allowedClaims, blockedClaims, disclaimer,
       promoPrice, stockStatus, images, videos
     - Claim-safety fields (allowedClaims, blockedClaims) are visually distinct
       with accent border and background

  C. SCRIPT EDITOR  (the heart of the app)
     - Vertical stack layout (no left/right split)
     - All sections shown inline, each with its own editor card
     - Section types: welcome, intro, benefit, proof, offer, objection,
       faq, transition, cta, closing (10 types)
     - Per-section: voice generation, audio playback, avatar generation,
       video playback, drag-to-reorder
     - Top bar: script name, product name, language, StatusChip
     - Voice toolbar: provider picker, voice picker, "Generate All" button
     - Avatar toolbar: avatar picker, aspect ratio, resolution, "Generate All"
     - Status chip: Draft → Generated → Voice Ready → Avatar Ready → Ready to Go Live
     - "New Script" button → product + section type picker + tone note
     - Delete confirmation dialog before removing a script
     - Pipeline stepper shows: product ✓, script active

  D. STUDIO / LIVE SCREEN  (OBS-driven)
     - Centered vertical layout (no right rail)
     - Center: vertical (9:16) live preview — the hero (5 FPS, 540px downscale)
     - Below preview: section switcher dropdown + status chip + control buttons
     - Status states: idle → connecting → building → ready → live → error
     - Buttons: "Start Studio Session" → "Go Live" → "Stop Live" → "End Session"
     - Pre-flight check: verifies OBS connected before starting session
     - Auto-advance: sections switch every ~15 seconds after Go Live
     - Pipeline stepper shows: product ✓, script ✓, voice ✓, avatar ✓, studio active
     - Script info card below controls (name, sections count, language, scene name)

  E. SETTINGS
     - Three sections:
       1. API Keys: OpenAgentic (Script LLM), HeyGen, WaveSpeed
          — saved to Keychain, shown as masked dots, never echoed back in full
       2. OBS Connection: host, port, password + "Test Connection" button
          with green/red result indicator
       3. Voice & Audio: provider picker (ElevenLabs/WaveSpeed), voice grid
          (filtered by language), model picker, format picker
       4. Avatar: HeyGen avatar grid (photo + name), aspect ratio picker,
          resolution picker, Avatar V toggle
       5. Script AI (OpenAgentic): base URL, model name
     - Default language and default voice settings
     - All settings persist across sessions

------------------------------------------------------------
## 3. Status language (use seller-friendly words)

Show clear human states, never raw codes:
  - Script:  Draft / Generated / Voice Ready / Avatar Ready / Ready to Go Live
  - OBS:     Connected (green) / Not connected (red) + how to fix
  - Stream:  separate "couldn't start (check setup)" from "dropped mid-stream"
  - AI jobs: "Writing script…", "Generating voice…", "Generating avatars…"
             with a spinner and the ability to cancel

------------------------------------------------------------
## 4. Hard UI rules

  - The user must always know WHAT state the script/stream is in.
  - Never let a job look frozen — always show progress or a clear error.
  - Destructive actions (delete script/product/project) need a confirm.
  - API keys are NEVER shown in plain text after saving.
  - Before "Go Live", warn if: OBS not connected, no avatar ready, or
    language/voice mismatch (e.g. Malay text with an English voice).
  - Errors are explained in plain language + the fix, not a stack trace.

------------------------------------------------------------
## 5. Visual QA checklist (Codex uses this)

When Codex opens the app, it should verify:
  [ ] App launches to Home without errors
  [ ] Dark premium theme is applied consistently (no unstyled white flashes)
  [ ] Each screen in the map (A-E) is reachable and renders
  [ ] Buttons have clear labels and visible hover/click states
  [ ] Status chips show correct state and update after actions
  [ ] Forms validate (e.g. empty product name is caught)
  [ ] Live preview area renders the 9:16 frame correctly
  [ ] Error states show friendly messages, not raw errors
  [ ] Layout holds at the default window size (no overlap/cutoff)
  [ ] Nothing on screen contains forbidden clean-room words (see CLEAN_ROOM_RULES)

------------------------------------------------------------
## 6. Out of scope for v1 UI (note so we don't scope-creep)

  - Comment/interaction panels (v2)
  - Multi-platform streaming config (v2)
  - Custom avatar training UI (v3)
  - Voice cloning UI (v3)
  - Jewelry-specific templates (v3)
  - Multi-room / 24-7 panels (v4)
