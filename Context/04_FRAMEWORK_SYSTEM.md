# AV5LiveStudio — Framework System

This file defines the technical conventions every agent (OpenCode, Codex) must
follow when writing or reviewing code. It keeps the project consistent and safe.
Read with 01_APP_ARCHITECTURE.

------------------------------------------------------------
## 1. Languages & core tech

  - Language:        TypeScript everywhere (no plain JS in app code)
  - Desktop shell:   Electron (current stable)
  - UI:              React 18 + Vite
  - UI components:   ONE kit only — decide at Phase 1.0 (shadcn/ui OR Ant Design 5)
  - OBS control:     obs-websocket-js
  - AI calls:        thin wrappers in src/main/ai/ (no SDK leaking into UI)
  - Storage:         local JSON via main process; macOS Keychain via safeStorage
  - Packaging:       electron-builder (only when we need a .app/.dmg)

------------------------------------------------------------
## 2. Project folder structure (target)

  AV5LiveStudio/
    Context/                 <- planning docs (these files)
    src/
      main/                  <- Electron MAIN process (Node side)
        index.ts             app entry
        ipc/                 typed IPC handlers (one file per topic)
        storage/             JSON read/write, atomic writes, backups
        keychain/            safeStorage wrappers for API keys
        obs/                 obs-websocket controller
        ai/
          llm.ts             OpenAgentic wrapper
          voice.ts           ElevenLabs wrapper
          avatar.ts          HeyGen wrapper
      preload/
        index.ts             typed bridge -> window.av5.*
      renderer/              <- React UI (no Node, no keys, no fs)
        screens/             Home, ProductLibrary, ScriptEditor, Studio, Settings
        components/          reusable UI pieces
        state/               UI state (zustand or simple context)
        lib/                 UI-side helpers (call window.av5.*)
    types/                   shared TypeScript types (Product, Script, etc.)
    .githooks/               pre-commit grep guard (clean room)
    electron-builder config, package.json, tsconfig, etc.

------------------------------------------------------------
## 3. Security framework (NON-NEGOTIABLE)

  - contextIsolation: TRUE, nodeIntegration: FALSE, sandbox where possible
  - The renderer NEVER imports Node modules, fs, or API SDKs directly
  - ALL privileged work happens in main, exposed via named IPC handlers
  - API keys: only in main process memory + Keychain; never sent to renderer
  - No secrets in code, in JSON files, or in git
  - External AI calls go ONLY to the three known providers; no other endpoints
  - Treat all API responses as untrusted input (validate before use)

------------------------------------------------------------
## 4. Code conventions

  - Strict TypeScript (no `any` unless justified with a comment)
  - Each module does ONE thing; small files over giant ones
  - All IPC channels are named and typed; document each in ipc/README
  - Async work always has: loading state, success path, and error path
  - User-facing errors are friendly strings; technical detail goes to a log
  - Comments explain WHY, not what
  - No forbidden clean-room words anywhere (see CLEAN_ROOM_RULES)

------------------------------------------------------------
## 5. Data & storage framework

  - Storage root: ~/Library/Application Support/AV5LiveStudio/
  - Every saved object has: id, schemaVersion, createdAt, updatedAt
  - Writes are ATOMIC: write temp file -> rename over the real file
  - Keep a .backup.json next to important docs (scripts, projects)
  - Cache/ is always safe to delete and rebuild
  - Never store secrets in JSON; secrets live in Keychain only

------------------------------------------------------------
## 6. AI wrapper framework

Each provider wrapper (llm/voice/avatar) must:
  - Take a simple typed input, return a simple typed output
  - Read its key from Keychain (never receive it from the renderer)
  - Handle: success, provider error, network error, timeout
  - For long jobs: return a job id; expose a poll/await function
  - Log requests (without keys) for debugging
  - Be swappable: the UI calls our wrapper, never the provider directly

------------------------------------------------------------
## 7. OBS framework

  - Connect to ws://localhost:4455 (configurable in Settings)
  - All OBS actions go through one obs/controller module
  - The controller exposes high-level actions:
      connect(), testConnection(), createScene(), addAvatarSource(),
      addProductCard(), startVirtualCam(), stopVirtualCam(),
      (v2) startStream(), stopStream()
  - Never modify OBS files or config on disk
  - If OBS is not running/connected, fail with a clear, fixable message

------------------------------------------------------------
## 8. Testing & verification framework

  - After each phase, the app must actually RUN (not just compile)
  - OpenCode states exactly what it built + how it verified it works
  - VDOAV5 does light QA: alignment to plan, structure, security, clean-room
  - Codex does deep QA: open the app, click through, visual checks (see UI_CONTEXT §5)
  - A phase is "done" only when it runs, passes QA, and Aliff approves
  - Clean up temp/test files before declaring done

------------------------------------------------------------
## 9. Git framework

  - Local git repo from Phase 1.0
  - Commit only when Aliff approves a phase
  - Commit messages: plain English, reference the phase (e.g. "Phase 1.2: product library")
  - NEVER commit: API keys, .env, secrets, anything with forbidden words
  - The pre-commit grep guard blocks forbidden clean-room words automatically
  - Tag each approved version (v1.0, v2.0, ...)

------------------------------------------------------------
## 10. Definition of Done (every phase)

  [ ] Does what the phase plan said
  [ ] App runs on macOS without crashing
  [ ] Follows security + framework rules above
  [ ] No forbidden clean-room words
  [ ] Friendly errors, no frozen states
  [ ] Light QA (VDOAV5) + visual QA (Codex) passed
  [ ] Aliff approved -> commit
