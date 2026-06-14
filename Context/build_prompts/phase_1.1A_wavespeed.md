# OpenCode Build Prompt — Phase 1.1A: WaveSpeed provider key + connection test

Record per the agent workflow. Result goes back to VDOAV5 for light QA.
SCOPE IS TIGHT: add the key + a test only. Do NOT build voice/avatar generation.

============================================================
COPY EVERYTHING BETWEEN >>> START and >>> END INTO OPENCODE
============================================================

>>> START

Context: Phase 1.1 (Settings + secure API-key storage + OBS test) is DONE,
committed (commit d57e390), and approved. The app has a Settings screen that
stores three keys (OpenAgentic, ElevenLabs, HeyGen) plus the OBS password in the
macOS Keychain via Electron safeStorage, all behind the typed window.av5 bridge.
Working tree is clean.

This is Phase 1.1A — a small add-on. Add WaveSpeed as a FOURTH provider key with
its own connection/verify test. SCOPE IS DELIBERATELY TIGHT: key storage + test
ONLY. Do NOT build any voice or avatar generation through WaveSpeed — that is
deferred to Phase 1.4 / 1.5.

WORKING DIRECTORY:
  /Users/videoavenys/VDOAV5/Vibecode/AV5LiveStudio/

READ FIRST:
  AGENTS.md
  Context/01_APP_ARCHITECTURE.md   (see the PROVIDERS block — WaveSpeed is now listed)
  Context/04_FRAMEWORK_SYSTEM.md   (AI wrapper + IPC + keychain conventions)
  Context/06_CLEAN_ROOM_RULES.md
  Context/09_DESIGN_SYSTEM.md

REMINDERS (AGENTS.md hard rules):
  - Security: keys only in Keychain, only in main, never to the renderer, never
    logged, never in JSON, never committed. Renderer only set/clear/status.
  - If the guard blocks a commit, STOP and report — never delete to pass.
  - Say "I decided X because Y"; don't claim Aliff approved anything.
  - One phase only. Do NOT start Phase 1.2, and do NOT build generation.

WAVESPEED API FACTS (from official docs):
  - Base URL:  https://api.wavespeed.ai/api/v3
  - Auth:      Authorization: Bearer <API_KEY>
  - It is an aggregator (1000+ models, incl. ElevenLabs-style TTS and HeyGen-style
    avatar). We will use it as an ALTERNATIVE route for voice/avatar LATER.
  - It is ASYNC: POST a task -> response gives data.id and data.urls.get -> poll
    GET /predictions/{id}/result until data.status is completed | failed.
  - Error codes: 401 invalid key, 403 account/suspended, 429 rate limit.
  - NOTE: a WaveSpeed key only works after the account is topped up; an un-topped
    key may authenticate but fail tasks. Account for this in the test wording.

BUILD THESE:

1. ADD WAVESPEED AS A 4TH SECRET
   - Extend the secret name allow-list with 'wavespeed' (alongside openagentic,
     elevenlabs, heygen, obsPassword). Reuse the EXISTING keychain wrapper and
     IPC pattern — do not fork a new mechanism.
   - Settings screen: add a "WaveSpeed" key field in the API Keys section, same
     Set / masked / Clear behavior as the other three. Add a one-line hint like
     "Aggregator — alternative voice & avatar models".

2. WAVESPEED CONNECTION TEST (main process)
   - main/wavespeed/controller.ts (or fit the existing ai/ structure) with a
     testConnection() that uses the stored key to make a CHEAP, READ-ONLY check.
   - Preferred: find a lightweight authenticated endpoint (account / balance /
     models list) in WaveSpeed's docs that returns 200 for a valid key WITHOUT
     spending credits or starting a generation. If such an endpoint exists, use it.
   - If NO such cheap read endpoint exists: do NOT submit a real generation task
     (that costs credits). Instead validate that a key is present and well-formed
     and return a clearly-labelled result like:
       { ok: true, verified: false, note: "Key saved. Live verification happens on
         first real use." }
     Distinguish 401 (bad key) from 403 (account not activated / topped up) from
     429 (rate limit) with plain-language reasons where you can detect them.
   - Whatever you choose, REPORT which approach you used and why.
   - Add av5.wavespeed.test() to the window.av5 bridge (named invoke/handle,
     input validated in main).

3. SETTINGS UI: a "Test WaveSpeed" button next to the key, showing a clear
   green/amber/red result with a plain-language message (green verified, amber
   "saved but not live-verified", red with the reason). Use the design tokens;
   keep one gold primary button per view max.

DO NOT (out of scope — will cause rework if built now):
  - No TTS generation, no avatar generation, no task submission/polling pipeline.
  - No changes to the script/product systems (they don't exist yet).
  - Don't refactor the existing 3-key flow beyond adding the 4th key cleanly.

VERIFY BEFORE REPORTING (actually run these):
  1. `npm run build` passes (typecheck clean, all layers bundle).
  2. `npm run dev` launches; Settings shows the 4th WaveSpeed key with Set/Clear;
     matches the dark/gold design; no devtools console errors.
  3. Save a test WaveSpeed value -> shows "Set", value NOT visible in UI, NOT in
     settings.json, NOT in logs; encrypted blob under userData/secure; Clear works.
  4. "Test WaveSpeed" with a clearly-bad key -> clear red 401-style message.
     (If you have no real key, say so; confirm the bad-key path + that the
     valid-key path is untested.)
  5. Clean-room guard still passes; nothing secret staged.

REPORT BACK with:
  - Files added/changed
  - The WaveSpeed test approach you chose (cheap endpoint vs format-only) and why
  - The av5.wavespeed.* surface added
  - Each verification step result (verified vs untested, clearly separated)
  - Any decision ("I decided X because Y") or blocker
  - Confirm NOT committed; stage + build + verify, then STOP for approval.

Do not start Phase 1.2. Stop after Phase 1.1A is verified.

>>> END

============================================================
AFTER OPENCODE FINISHES
============================================================
Aliff: paste OpenCode's full reply back to VDOAV5. Because this touches a secret,
VDOAV5 will re-check that no key leaked into git before commit, then you approve.
