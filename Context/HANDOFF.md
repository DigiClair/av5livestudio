# Handoff: AV5LiveStudio

Last updated: 2026-06-17, after Phase 1.7 (v1 polish) shipped.

============================================================
## CURRENT STATE
============================================================

- v1 (MVP), Phase 1.7 COMPLETE. Awaiting Aliff approval to tag v1.0.
- Latest commit: `c16bec8` (Phase 1.7: v1 polish + full run-through)
- Branch: `main` (clean working tree)
- All phases 1.0–1.7 done and committed.

============================================================
## PHASE SUMMARY
============================================================

Phase 1.0  skeleton            DONE  (05d67f4 predecessor)
Phase 1.1  settings + keys    DONE
Phase 1.2  product library    DONE
Phase 1.3  script generation  DONE  (Xiaomi MiMo v2.5)
Phase 1.4  voice TTS          DONE  (ElevenLabs active, WaveSpeed stubbed)
Phase 1.4A ElevenLabs+WaveSpeed DONE (f702945)
Phase 1.5  avatar (HeyGen)    DONE  (3a66260)
Phase 1.6  OBS scene+preview  DONE  (7f12c74)
Phase 1.7  v1 polish          DONE  (c16bec8)

============================================================
## CRITICAL THINGS TO REMEMBER
============================================================

1. HeyGen audio upload: MUST use multipart/form-data (not JSON).
   The audio file must be a real File/Blob object, not a base64 string.
   This was the root cause of the Phase 1.5 bug.

2. obs-websocket-js v5 import:
   MUST use `import { OBSWebSocket } from 'obs-websocket-js'` (named import).
   Default import returns a module object, not the constructor.
   This caused the Phase 1.6 "not a constructor" bug.

3. Renderer CSP: No `eval()`, no `new Function()`, no inline scripts.
   All API calls go through IPC → main process.

4. Clean room rules: `.githooks/pre-commit` enforces:
   - No console.log in production code
   - No hardcoded secrets
   - Build must pass
   - Typecheck must pass

5. OBS Go Live uses StartStream (RTMP), NOT VirtualCam.
   Virtual camera doesn't carry audio on macOS.

6. Script LLM: Xiaomi MiMo v2.5 via OpenAgentic endpoint.
   Base URL and model configurable in Settings.

7. Voice: ElevenLabs is active. WaveSpeed is stubbed (returns mock audio).
   ElevenLabs key is in a separate "Voice & Audio" settings section.

8. Avatar: HeyGen (Avatar V and Avatar IV engines supported).

============================================================
## USEFUL COMMANDS
============================================================

  npm run dev          # Start dev server
  npm run build        # Typecheck + production build
  .githooks/pre-commit # Run all pre-commit checks
  git log --oneline    # View commit history

============================================================
## WORKING STYLE
============================================================

- Aliff prefers "plan before execute" for bulk operations.
- Read-only by default. Never delete/move/rename without permission.
- Step-by-step instructions must be beginner-friendly.
- Malay/English mixed is OK.
- VDOAV5 Agent (Hermes) is the orchestrator. OpenCode/Codex for coding.

============================================================
## WHAT'S NEXT
============================================================

1. Aliff tests the full flow manually.
2. If approved → tag v1.0: `git tag v1.0 && git push origin v1.0`
3. After v1.0 → Phase 2 planning (TikTok integration, batch processing, etc.)
