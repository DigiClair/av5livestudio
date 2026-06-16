# AV5LiveStudio — Versions Roadmap

The big plan, divided into versions. Each version has phases. We finish and
approve one version before detailing the next in full. VDOAV5 keeps the live
status in 03_PROGRESS_TRACKER.

Principle: each phase ships something that actually RUNS. Sequence is the
contract, not the dates.

============================================================
## VERSION 1 — MVP DEMO
Goal: one avatar reads a skincare script -> local preview + virtual camera.
============================================================

  Phase 1.0  Project skeleton
    - Electron + React + TypeScript scaffold, SAFE security settings
      (contextIsolation on, nodeIntegration off, typed preload bridge)
    - Clean-room day-1 files + pre-commit grep guard
    - Local git repo
    - App launches to an empty Home screen
    Deliverable: app opens, shows Home, git ready.

  Phase 1.1  Settings + API keys + OBS connection
    - Settings screen
    - API keys (OpenAgentic, ElevenLabs, HeyGen) saved to macOS Keychain, masked
    - OBS websocket "Test connection" with clear green/red result
    Deliverable: keys stored safely, OBS connection proven.

  Phase 1.2  Product library (skincare)
    - Add/edit/delete skincare products with STRUCTURED fields
    - Claim-safety fields (allowed/blocked claims, disclaimer) visually distinct
    - Saved as local JSON
    Deliverable: Aliff can save a real Avenys skincare product.

  Phase 1.3  Script generation (OpenAgentic)
    - Generate a script from product + chosen section types
    - Script editor: edit text, reorder sections, status chip
    - Brand-safe, spoken-host style, EN + BM
    - Saved as local JSON
    Deliverable: a real editable skincare script from a product.

  Phase 1.4  Voice (ElevenLabs)
    - Per-section voice audio generation
    - Per-section audio preview
    - Language/voice mismatch warning before spending credits
    Deliverable: the script can be heard, section by section.

  Phase 1.5  Avatar (HeyGen)
    - Avatar video/stream from script + voice
    - Clear "building avatar..." progress + cancel
    Deliverable: an avatar that speaks the script.

  Phase 1.6  OBS studio scene + preview
    - App builds a 9:16 OBS scene: avatar + product card + background
    - Local live preview renders
    [x] OBS streaming output works (StartStream, not VirtualCam)
    Deliverable: avatar reading the script, visible in preview + OBS stream.

  Phase 1.7  v1 polish + full run-through
    [x] Whole flow smooth end to end
    [x] Friendly errors, no frozen states
    [x] Pipeline stepper shows complete states
    [x] Delete confirmation dialogs (products + scripts)
    [x] Studio pre-flight check (OBS connected)
    [x] Navigation across all screens
    Aliff approves -> tag v1.0
    Deliverable: a real, demoable v1.

============================================================
## VERSION 2 — INTERACTION
Goal: go live to real TikTok, ingest comments, AI auto-reply, control room.
(Phases detailed when v1 is approved — outline only for now.)
============================================================

  Phase 2.0  Real streaming output (OBS RTMP to TikTok) + stream-key handling
  Phase 2.1  Live comment ingest (TikTok)
  Phase 2.2  AI auto-reply (OpenAgentic) with approve-before-send
  Phase 2.3  Live Director / control room: see queue, manual scene switch,
             edit/skip replies, PANIC stop
  Phase 2.4  v2 polish + QA + approve -> tag v2.0

============================================================
## VERSION 3 — ADVANCED
Goal: custom avatars, voice cloning, multilingual SEA, jewelry templates.
(Outline only.)
============================================================

  Phase 3.0  Custom avatar flow (HeyGen)
  Phase 3.1  Voice cloning flow (ElevenLabs)
  Phase 3.2  Multilingual scripts (BM/EN/Mandarin/Tagalog/Vietnamese/Thai)
             with side-by-side translation
  Phase 3.3  Jewelry product fields + macro visual cue templates
             (Avenys & Co quiet-luxury direction, red box brand anchor)
  Phase 3.4  v3 polish + QA + approve -> tag v3.0

============================================================
## VERSION 4 — SCALE
Goal: cost control + automation. (Outline only.)
============================================================

  Phase 4.0  Self-host AI models (TTS / lip-sync / avatar) for unit cost
  Phase 4.1  Multi-room (more than one broadcast)
  Phase 4.2  24/7 unattended / auto-broadcast mode
  Phase 4.3  v4 polish + QA + approve -> tag v4.0

============================================================
## Notes
============================================================
  - We only detail the NEXT version's phases fully once the current one ships.
  - Anything can be re-scoped at a version boundary based on what we learned.
  - macOS-first throughout; single-user; no billing/login/backend unless that
    decision is explicitly revisited and logged in the Progress Tracker.
