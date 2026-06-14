# OpenCode Build Prompt — Phase 1.1: Settings + API keys + OBS connection

Record per the agent workflow. Result goes back to VDOAV5 for light QA.

============================================================
COPY EVERYTHING BETWEEN >>> START and >>> END INTO OPENCODE
============================================================

>>> START

Context: Phase 1.0 (project skeleton) is DONE, committed, and approved by Aliff.
The app builds and launches to the Home screen with the dark + champagne-gold
look and the static pipeline stepper. Commits on main: "Phase 1.0: project
skeleton" and "Add AGENTS.md agent entry point". Working tree is clean.

This is Phase 1.1. Build the Settings screen, secure API-key storage, and the
OBS connection test. No product/script/voice/avatar features yet.

WORKING DIRECTORY:
  /Users/videoavenys/VDOAV5/Vibecode/AV5LiveStudio/

READ FIRST (source of truth):
  AGENTS.md
  Context/01_APP_ARCHITECTURE.md   (security model, AI/OBS layers, §3-§4-§7)
  Context/02_UI_CONTEXT.md         (Settings screen spec, §2E + status language)
  Context/04_FRAMEWORK_SYSTEM.md   (conventions, IPC, keychain, OBS framework)
  Context/06_CLEAN_ROOM_RULES.md   (forbidden words — guard enforces them)
  Context/09_DESIGN_SYSTEM.md      (build the UI to these tokens)

REMINDERS (from AGENTS.md hard rules):
  - Security non-negotiable: contextIsolation true / nodeIntegration false /
    sandbox true. The renderer NEVER touches fs, keychain, or network directly —
    everything goes through the typed window.av5 preload bridge to main.
  - API keys live ONLY in the macOS Keychain (Electron safeStorage), only in the
    main process. Never sent back to the renderer in full, never written to JSON,
    never logged, never committed.
  - If the guard blocks a commit, STOP and report — do NOT delete files to pass.
  - Don't claim Aliff "approved" anything; say "I decided X because Y".
  - One phase only. Stop after Phase 1.1 is verified.

GOAL OF THIS PHASE:
  Aliff can open Settings, save his three API keys securely, and test the OBS
  connection with a clear pass/fail result.

BUILD THESE:

1. SETTINGS SCREEN (renderer/screens/Settings.tsx)
   Reachable from Home (add a simple Settings button/icon in the app chrome — a
   minimal nav is fine; the pipeline stepper stays as-is). Sections:
   a) API Keys: three labelled fields — OpenAgentic, ElevenLabs, HeyGen.
      - On load, show whether each key is "Set" or "Not set" (never show the key).
      - Entering a value and clicking Save stores it in the Keychain.
      - After save, the field shows masked dots / a "Set" state, never the value.
      - A "Clear" action per key removes it from the Keychain.
   b) OBS Connection: host (default 127.0.0.1), port (default 4455), password
      (optional). A "Test connection" button shows a clear result:
         green "Connected to OBS" or red "Couldn't connect" + a short plain-
         language reason (e.g. "Is OBS open with WebSocket enabled?").
   c) Defaults: default language (English / Bahasa Malaysia) and a placeholder
      for default voice (just persist the choice for now).
   Use the design tokens. One primary (gold) button per view max. Friendly
   errors, never raw codes.

2. SECURE KEY STORAGE (main process)
   - main/keychain/  — wrapper over Electron safeStorage. Functions:
       setSecret(name), getSecretStatus(name) -> "set"|"unset" (NOT the value),
       hasSecret(name), deleteSecret(name).
   - Encrypted blobs persist under the app's userData dir
     (~/Library/Application Support/AV5LiveStudio/secure/), NOT in the repo.
   - Only main ever reads the actual secret value. The renderer can only ask to
     set/clear and to read the STATUS (set/unset).

3. NON-SECRET SETTINGS (main process)
   - main/storage/ — atomic JSON read/write (temp file -> rename) for
     settings.json (language, default voice, OBS host/port — NOT the OBS
     password; password is a secret, goes to Keychain).
   - Stored under userData (~/Library/Application Support/AV5LiveStudio/).

4. OBS CONTROLLER (main process)
   - Add obs-websocket-js dependency.
   - main/obs/controller.ts with connect(host, port, password) and
     testConnection() that returns { ok: true } or { ok: false, reason }.
   - testConnection connects, confirms OBS responds (e.g. fetch version), then
     disconnects. Never modifies anything in OBS. Clear reason strings for the
     common failures (OBS not running / wrong port / auth failed).

5. TYPED IPC BRIDGE (preload + main)
   - Grow window.av5 with a small, typed, named surface, e.g.:
       av5.settings.get(), av5.settings.set(patch)
       av5.keys.status(), av5.keys.set(name, value), av5.keys.clear(name)
       av5.obs.test(params)
   - Each is a named ipcRenderer.invoke channel with a matching ipcMain.handle.
   - Validate inputs in main; treat all renderer input as untrusted.
   - Document each channel briefly in src/main/ipc (a short README or comments).

VERIFY BEFORE REPORTING (actually run these):
  1. `npm run build` passes (typecheck clean, all layers bundle).
  2. `npm run dev` launches; Settings screen opens from Home; matches the
     dark/gold design; no devtools console errors.
  3. Save a test API key -> it shows "Set" and the raw value is NOT visible in
     the UI, NOT in settings.json, NOT in any log. Confirm the encrypted blob
     lives under userData/secure, not in the repo. Clear works.
  4. OBS test: show the result with OBS closed (expect a clear red failure +
     reason). If you can, also confirm the success path; if OBS isn't available
     to you, say so and confirm the failure path + that success is untested.
  5. Re-launch the app -> saved keys still show "Set", settings persist.
  6. Clean-room guard still passes on the commit. Nothing secret is staged
     (no keys, no secure/ blobs, no .env).

REPORT BACK with:
  - Files added/changed (tree)
  - The window.av5 surface you exposed (channel names + shapes)
  - Confirmation of each verification step (what you actually saw), clearly
    separating verified vs untested (e.g. OBS success path if no OBS available)
  - Any decision you made (say "I decided X because Y") or blocker
  - Confirm you did NOT commit yet (Aliff approves first) OR, if you committed,
    the commit hash and that the guard passed. Prefer: stage + build + verify,
    then STOP for approval before committing.

Do not start Phase 1.2. Stop after Phase 1.1 is verified.

>>> END

============================================================
AFTER OPENCODE FINISHES
============================================================
Aliff: paste OpenCode's full reply back to VDOAV5 for light QA, then we run the
Codex visual-QA check, then you approve, then commit. (For phases that touch
secrets like this one, prefer OpenCode stops BEFORE committing so VDOAV5 can
verify no secret leaked into git first.)
