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
     - List of live-room projects as cards (thumbnail, name, last edited)
     - "New Live Room" button
     - Quiet header with Avenys feel

  B. PRODUCT LIBRARY
     - List of saved Avenys products (skincare first)
     - Add / edit a product using STRUCTURED fields (not one big text box)
     - Skincare fields: name, benefits, ingredients, texture, how-to-use,
       who-should-use, who-should-avoid, allowed claims, blocked claims,
       disclaimer, price, images
     - Claim-safety fields are visually distinct (this is brand/legal critical)

  C. SCRIPT EDITOR  (the heart of the app)
     - Left: section list (welcome, intro, benefit, proof, offer, cta, closing)
       drag to reorder
     - Center: the selected section's spoken text (editable)
     - Per-section: voice preview button, visual-cue picker
     - Top: script name, language (EN / BM), chosen voice, chosen avatar,
       and a clear STATUS chip: Draft -> Generated -> Audio Ready ->
       Avatar Ready -> Live Ready
     - "Generate Script (AI)" button (input: product + section types)
     - "Generate Voice" and "Generate Avatar" actions

  D. STUDIO / LIVE SCREEN  (OBS-driven)
     - Center: vertical (9:16) live preview — the hero
     - Bottom: Scene / Source / Audio meter strip
     - Right: the active script (current line + queued lines), Go Live controls
     - Status row: OBS connected?, virtual camera on?, CPU/frame rate
     - Big clear buttons: "Start Preview", "Go Live (Virtual Camera)", "Stop"

  E. SETTINGS
     - API keys entry (OpenAgentic, ElevenLabs, HeyGen) — saved to Keychain,
       shown as masked dots, never echoed back in full
     - OBS connection settings (host, port, password) + a "Test connection"
       button with a clear green/red result
     - Default language, default voice

------------------------------------------------------------
## 3. Status language (use seller-friendly words)

Show clear human states, never raw codes:
  - Script:  Draft / Generated / Voice Ready / Avatar Ready / Ready to Go Live
  - OBS:     Connected (green) / Not connected (red) + how to fix
  - Stream:  separate "couldn't start (check setup)" from "dropped mid-stream"
  - AI jobs: "Writing script...", "Making voice...", "Building avatar..."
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
