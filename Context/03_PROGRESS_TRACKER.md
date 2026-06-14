# AV5LiveStudio — Progress Tracker

This is the living status board. VDOAV5 updates it after each approved phase.
Aliff can glance here anytime to see where we are.

Legend:  [ ] not started   [~] in progress   [x] done & approved   [!] blocked

Last updated: 2026-06-14 (project kickoff — planning files created)

============================================================
## CURRENT POSITION
============================================================
  Active version: v1 (MVP demo)
  Active phase:   Phase 1.4 (voice / ElevenLabs) — NOT STARTED (next session)
  Blocked on:     nothing — ready to write the Phase 1.4 build prompt when Aliff resumes

  Phase 1.3 APPROVED + COMMITTED 2026-06-14 (commit cdcf88f). Script generation:
    OpenAI-compatible LLM wrapper (key in Keychain; baseUrl+model in Settings),
    versioned claim-safe prompt template (av5.script.skincare v1), generate flow,
    script storage (userData/scripts/<id>.json), Script Editor (sections edit/
    reorder/add/remove, status chip, EN/BM). VDOAV5 audited the claim-safety prompt
    (blocked claims forbidden, allowed-only, standing medical ban) — sound. No key
    in git; build passes.
    LIVE-PROVEN by Aliff: openagentic.id unreachable from his Mac -> switched to
    Xiaomi MiMo v2.5 (OpenAI-compatible) in Settings -> real script generated OK.
    English/BM both work (language is a per-script toggle; defaults to EN).
    POSSIBLE FUTURE TWEAK (not a bug): Script Editor defaults language to EN, not
    the Settings default — fold a "default to Settings language" fix into a later
    phase if Aliff wants Malay-first by default.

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
    [ ] Generate per-section voice audio
    [ ] Per-section audio preview in editor
    [ ] Language/voice mismatch warning (e.g. Malay text + English voice)

  Phase 1.5 — Avatar (HeyGen)
    [ ] Generate avatar video/stream from script + voice
    [ ] Clear "building avatar..." progress + cancel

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
