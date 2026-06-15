# AV5LiveStudio — Progress Tracker

This is the living status board. VDOAV5 updates it after each approved phase.
Aliff can glance here anytime to see where we are.

Legend:  [ ] not started   [~] in progress   [x] done & approved   [!] blocked

Last updated: 2026-06-15 (Phase 1.5 avatar shipped — HeyGen active)

============================================================
## CURRENT POSITION
============================================================
  Active version: v1 (MVP demo)
  Active phase:   Phase 1.6 (OBS studio scene + preview) — NOT STARTED
  Blocked on:     nothing — ready to plan Phase 1.6

  Phase 1.5 APPROVED + COMMITTED 2026-06-15 (3a66260). Avatar end-to-end working:
    HeyGen avatar system: key storage (Keychain), test connection (/v1/user/me
    with billing info), fetch avatars (paginated /v3/avatars with private+public),
    avatar picker grid in Settings, cost estimation per section + total,
    avatar generation pipeline (upload audio → create video → poll → download MP4),
    av5video:// custom protocol for renderer playback, Avatar V preference with
    auto-fallback to Avatar IV, per-section avatar manifest on script JSON,
    "Generate Avatar for All" sequential runner, progress phases
    (uploading/submitted/rendering/downloading) surfaced to renderer.
    LIVE-PROVEN by Aliff: key → test → fetch avatars → pick avatar → generate
    avatar for section → MP4 plays in editor.

  Phase 1.5 bugs fixed during session:
    1. Avatar fetch returned empty — code expected body.data.avatars but HeyGen
       returns body.data as the array directly. Also pagination query param was
       'next_token' but HeyGen expects 'token'. Both fixed.
    2. Audio upload returned 400 — code sent raw bytes with Content-Type:
       audio/mpeg but HeyGen /v3/assets requires multipart/form-data with a
       'file' field. Fixed by Codex (multipart upload + asset_id response field).

  CSP updated for Phase 1.5: media-src now includes av5video:// alongside
    av5audio://, img-src includes https: for HeyGen avatar thumbnails.

============================================================
## VERSION 1 — MVP DEMO
"One avatar reads a skincare script -> local preview + virtual camera"
============================================================

  Phase 1.0 — Project skeleton
    [x] Electron + React + TypeScript app scaffolded (safe security settings)
    [x] Clean-room day-1 files + pre-commit grep guard in repo
    [x] App launches to an empty Home screen
    [x] Git repo initialized (local)
    DONE + APPROVED 2026-06-14. Build verified, security verified, design tokens
    match, pipeline stepper renders. See CURRENT POSITION for QA notes.

  Phase 1.1 — Settings + API keys + OBS connection
    [ ] Settings screen
    [ ] API keys saved to macOS Keychain (masked, never echoed)
    [ ] OBS websocket "Test connection" works (green/red result)

  Phase 1.1A — WaveSpeed provider key + connection test
    [x] WaveSpeed added as a 4th API key in Settings (Keychain storage)
    [x] WaveSpeed key verify/test button (read-only probe, no credits)
    [x] WaveSpeed registered in architecture as alt voice/avatar provider
    DONE + APPROVED + COMMITTED 2026-06-14 (ee05c71). Generation still deferred
    to Phase 1.4 / 1.5.

  Phase 1.2 — Product library (skincare)
    [x] Add/edit/delete a skincare product with structured fields
    [x] Claim-safety fields present and visually distinct
    [x] Products saved as local JSON
    DONE + APPROVED + COMMITTED 2026-06-14 (69939f1). 3 real Avenys products seeded.

  Phase 1.3 — Script generation (OpenAI-compatible LLM)
    [x] Generate a script from a product + section types
    [x] Script editor: edit, reorder sections, status chip
    [x] Script saved as local JSON
    DONE + APPROVED + COMMITTED 2026-06-14 (cdcf88f). Live-proven with Xiaomi
    MiMo v2.5 (openagentic.id unreachable from Aliff's Mac). EN + BM both work.

  Phase 1.4 — Voice (ElevenLabs)
    [x] Generate per-section voice audio
    [x] Per-section audio preview in editor
    [x] Language/voice mismatch warning (e.g. Malay text + English voice)
    DONE + APPROVED + COMMITTED 2026-06-15. ElevenLabs is the active provider
    (eleven_multilingual_v2 supports Malay); WaveSpeed key + test working but
    TTS generation stubbed. MiMo TTS removed (Aliff's MiMo SGP key rejected
    auth — kept as Script LLM only). CSP updated for av5audio:// playback.

  Phase 1.5 — Avatar (HeyGen)
    [x] Generate avatar video/stream from script + voice
    [x] Clear "building avatar..." progress + cancel
    DONE + APPROVED + COMMITTED 2026-06-15 (3a66260). HeyGen avatar pipeline
    end-to-end: upload audio (multipart/form-data) → create video (Avatar V
    preferred, IV fallback) → poll → download MP4 → av5video:// playback.
    Cost estimation shown before generation. Avatar picker with private+public
    avatars. Two API bugs fixed during session (response parsing + upload format).

  Phase 1.6 — OBS studio scene + preview
    [ ] App builds an OBS scene (avatar + product card + background)
    [ ] Local live preview (9:16) renders
    [ ] Virtual camera output works

  Phase 1.7 — v1 polish + full run-through
    [ ] Full flow works end to end: product -> script -> voice -> avatar -> preview
    [ ] Friendly errors everywhere, no frozen states
    [ ] Visual QA (Codex) passed
    [ ] Aliff approves v1 -> tag/commit as v1.0

============================================================
## VERSION 2 — INTERACTION (planned, not detailed yet)
============================================================
  [ ] Push to real TikTok (OBS RTMP)
  [ ] Live comment ingest
  [ ] AI auto-reply (with approval)
  [ ] Live Director / control room + PANIC stop
  (Phases to be detailed when v1 is approved.)

============================================================
## VERSION 3 — ADVANCED (planned)
============================================================
  [ ] Custom avatars (HeyGen)
  [ ] Voice cloning (ElevenLabs)
  [ ] Multilingual SEA scripts
  [ ] Jewelry templates + macro visual cues

============================================================
## VERSION 4 — SCALE (planned)
============================================================
  [ ] Self-host AI models (cost control)
  [ ] Multi-room
  [ ] 24/7 unattended broadcast

============================================================
## DECISION LOG (things we locked, so we don't re-debate)
============================================================
  2026-06-14  Platform = macOS only (Aliff's machine)
  2026-06-14  Single user — no login, no billing, no backend, no database
  2026-06-14  First product type = skincare
  2026-06-14  v1 output = local preview + virtual camera (TikTok in v2)
  2026-06-14  v1 includes real avatar (HeyGen) + real voice (ElevenLabs)
  2026-06-14  Languages = English + Bahasa Malaysia
  2026-06-14  OBS = installed by Aliff, driven via obs-websocket (not bundled in v1)
  2026-06-14  Keys stored in macOS Keychain via Electron safeStorage
  2026-06-14  Design = dark precision UI (Linear-inspired) + champagne-gold
              accent (#C9A86A) + cinematic media-hero live screen (Runway-inspired)
  2026-06-14  Pipeline stepper (Product->Script->Voice->Avatar->Studio->Live) is
              the persistent spine of the UI; locked steps gate progress
  2026-06-14  DESIGN.md token file created (Context/09_DESIGN_SYSTEM.md),
              lint-passed: 0 errors, WCAG AA contrast

============================================================
## OPEN QUESTIONS (answer when relevant, not blocking)
============================================================
  - UI kit: shadcn vs Ant Design 5? (decide at Phase 1.0)
  - Which HeyGen mode for v1: pre-rendered clip vs streaming avatar?
  - Exact ElevenLabs + HeyGen account limits/quotas Aliff has?
