# AV5LiveStudio — App Architecture

Platform: macOS desktop. Single user (Aliff). No cloud backend.
This file is the technical map. Read with 00_PROJECT_OVERVIEW and 04_FRAMEWORK_SYSTEM.

------------------------------------------------------------
## 1. High-level shape

AV5LiveStudio is ONE desktop app (Electron) that talks to:
  (a) a separate OBS Studio process  -> over obs-websocket (localhost)
  (b) cloud AI APIs                  -> over HTTPS (OpenAgentic, ElevenLabs, HeyGen)

There is NO server we build, NO database, NO login. All state is local JSON
files on Aliff's Mac. API keys are stored in the macOS Keychain.

   +-------------------------------------------------------------+
   |                    AV5LiveStudio (Electron)                 |
   |                                                             |
   |   RENDERER (React UI)        MAIN PROCESS (Node)            |
   |   - script editor            - file storage (JSON)         |
   |   - product entry            - keychain (API keys)         |
   |   - avatar/voice picker      - OBS controller (websocket)  |
   |   - live preview             - AI API clients              |
   |   - control buttons          - typed IPC bridge            |
   |        |   ^                        |   ^                   |
   |        |   | (typed IPC, preload)   |   |                   |
   +--------|---|------------------------|---|-------------------+
            |   |                        |   |
            v   |                        v   |
        [ UI events ]            +-------------------+   +------------------+
                                 |   OBS Studio       |   |  Cloud AI APIs   |
                                 |  (separate app)    |   |  OpenAgentic     |
                                 |  via obs-websocket |   |  ElevenLabs      |
                                 |  localhost:4455    |   |  HeyGen          |
                                 +-------------------+   +------------------+

------------------------------------------------------------
## 2. The two processes (Electron) — SECURITY MATTERS

We do this the SAFE way (the research warns hard against the competitor's unsafe setup):

  RENDERER (the UI, React)
    - contextIsolation: TRUE
    - nodeIntegration: FALSE
    - Talks to main ONLY through a typed preload bridge (window.av5.*)
    - Never touches the filesystem, keychain, or APIs directly

  MAIN PROCESS (Node backend of the app)
    - Owns ALL sensitive work: file I/O, Keychain, OBS control, API calls
    - Exposes a small, named set of IPC handlers to the renderer
    - This is the only place API keys ever live in memory

Why: if the UI is ever compromised, it can't directly leak keys or hit the disk.

------------------------------------------------------------
## 3. OBS integration (the streaming engine)

  - Aliff installs OBS Studio normally (we do NOT bundle or modify it in v1;
    bundling a portable copy is a v2+ polish task).
  - OBS has obs-websocket built in (OBS 28+). Aliff enables it once.
  - Our app connects to ws://localhost:4455 using obs-websocket-js.
  - The app creates/controls scenes, sources, and the virtual camera through
    websocket commands. We NEVER edit OBS files or link its code.
  - v1 output: OBS virtual camera + OBS local preview.
  - v2 output: OBS RTMP push to TikTok.

License note: this "separate process over websocket" design is exactly what
keeps us legally clean (no GPL contamination). Non-negotiable. See CLEAN_ROOM_RULES.

------------------------------------------------------------
## 4. AI service layer (all cloud, all in main process)

Each provider is hidden behind our OWN small wrapper module, so we can swap
providers later without touching the UI:

  ai/llm.ts         -> OpenAgentic  : generate script, translate, (later) replies
  voice/elevenlabs.ts -> ElevenLabs  : text -> audio file (TTS)
  voice/wavespeed.ts  -> WaveSpeed   : text -> audio file (stubbed)
  avatar/heygen.ts    -> HeyGen      : script/audio -> avatar video

PROVIDERS (4 keys, all stored in Keychain):
  - OpenAgentic : LLM (script, translation, replies)
  - ElevenLabs  : voice/TTS (direct)
  - HeyGen      : avatar (direct)
  - WaveSpeed   : aggregator (1000+ models incl. ElevenLabs-style TTS + HeyGen-
                  style avatar) — an ALTERNATIVE route for voice and/or avatar.
                  Base URL https://api.wavespeed.ai/api/v3 ; auth Bearer token.
                  IMPORTANT: WaveSpeed is ASYNC — POST submits a task and returns
                  a task id; you POLL GET /predictions/{id}/result until status is
                  completed|failed (image ~2s, video ~5s interval). The voice and
                  avatar wrappers must support BOTH a direct provider (sync-ish)
                  and the WaveSpeed submit-then-poll pattern, selected per feature.
                  WaveSpeed key only works after the account is topped up.

Rules:
  - All calls are async; UI shows a clear "working..." state.
  - Long jobs (avatar render) return a job id; we poll or wait for completion.
  - Keys come from Keychain, never hardcoded, never sent to the renderer.
  - Each wrapper has ONE job and a clean input/output shape.

------------------------------------------------------------
## 5. The data model (local JSON, no database)

Stored under: ~/Library/Application Support/AV5LiveStudio/

  settings.json            app prefs (NOT keys — keys go to Keychain)
  products/<id>.json       one Avenys product = structured knowledge
  scripts/<id>.json        one live script (sections, voice, avatar, status)
  projects/<id>/           one live-room project
     project.json          scenes, sources, chosen script, output settings
     assets/               downloaded/generated media (audio, avatar clips)
  cache/                   regenerable media (safe to delete)

PRODUCT object (skincare-first fields):
  id, brand, name, category, price, promoPrice, stockStatus,
  sellingPoints[], ingredientHighlights[], texture, howToUse,
  whoShouldUse, whoShouldAvoid, claimAllowed[], claimBlocked[],
  disclaimer, images[], videos[]

SCRIPT object:
  id, name, language, voiceId, speed, avatarId,
  status (draft | generated | voice_ready | avatar_ready | live_ready),
  productId,
  sections[] -> { id, type, title, spokenText, visualCue, order,
                  voice: SectionVoice, avatar: SectionAvatar }
  section type in: welcome | intro | benefit | proof | objection | faq |
                   offer | cta | transition | closing

PROMPT TEMPLATE registry (versioned, admin-visible):
  id, name, version, category, language, system_rules, input_schema,
  output_schema, safety_rules (skincare claim guardrails!), examples, active

------------------------------------------------------------
## 6. The live broadcast flow (v1)

  1. Aliff enters/loads a skincare product.
  2. App generates a script (OpenAgentic) from structured product fields.
  3. Aliff edits/approves the script in the editor.
  4. App generates voice audio per section (ElevenLabs).
  5. App generates avatar video/stream from script+voice (HeyGen).
  6. App tells OBS: build a scene with the avatar + product card + background.
  7. Aliff hits "Go Live (preview)": OBS shows it + outputs virtual camera.
  8. (v2) OBS pushes to TikTok; comments come in; AI replies.

------------------------------------------------------------
## 7. What we deliberately do NOT build (and why)

  - No backend server      -> single user, app calls APIs directly
  - No database            -> JSON files are enough for one user
  - No auth/billing        -> internal tool, only Aliff
  - No local AI models     -> cloud APIs already cover it (v1-v3)
  - No custom OBS plugin    -> obs-websocket is enough
  - No Windows support     -> Aliff is on macOS

------------------------------------------------------------
## 8. Tech stack (locked for v1)

  Desktop shell:  Electron (latest LTS-ish) on macOS
  UI:             React + Vite + Tailwind CSS 4 + custom design tokens
  OBS control:    obs-websocket-js
  AI clients:     official SDKs or simple fetch wrappers (OpenAgentic,
                  ElevenLabs, HeyGen)
  Storage:        local JSON via the main process; Keychain via safeStorage
  Language:       TypeScript (safer for agent-written code)
  Packaging:      electron-builder (mac .app / .dmg) — only when we need it
