# AV5LiveStudio — Codex Handoff: Phase 1.5 Avatar Bug Fix

> Paste this into Codex as your first message.
> Written: 2026-06-15, by VDOAV5 Agent.

---

## Your task

You are picking up AV5LiveStudio, a macOS Electron desktop app for AI-hosted
Avenys live-commerce streaming. Phase 1.5 (HeyGen Avatar) was built by OpenCode
but has a bug that needs fixing before it can be committed.

## Step 1 — Get familiar with the project

WORKING DIRECTORY:
  /Users/videoavenys/VDOAV5/Vibecode/AV5LiveStudio/

READ THESE FIRST (in order):
  1. AGENTS.md (repo root — hard rules, security, clean-room)
  2. Context/03_PROGRESS_TRACKER.md (where we are now)
  3. Context/01_APP_ARCHITECTURE.md (technical map)
  4. Context/06_CLEAN_ROOM_RULES.md (forbidden words — mandatory)
  5. Context/09_DESIGN_SYSTEM.md (design tokens)

KEY FACTS:
  - Electron + React + TypeScript (electron-vite, strict TS)
  - macOS only, single user (Aliff), no backend/login/database
  - API keys in macOS Keychain (Electron safeStorage), NEVER in code/JSON/git
  - Dark UI + champagne-gold (#C9A86A) accent
  - contextIsolation: true, nodeIntegration: false, sandbox: true
  - All AI calls go through main process, renderer uses typed window.av5 bridge

GIT STATE:
  - Last commit: 6b6131f (Phase 1.4 voice done)
  - Working tree is DIRTY with Phase 1.5 changes (not committed yet)
  - Phase 1.5 added: src/main/avatar/ (heygen.ts, pricing.ts, protocol.ts, service.ts),
    src/main/storage/video.ts, plus changes to 10 existing files
  - Build passes clean: `npm run build` succeeds with no errors

WHAT WORKS IN PHASE 1.5 (already tested by Aliff):
  - HeyGen API key save to Keychain: WORKS
  - HeyGen Test Connection (GET /v1/user/me): WORKS (shows billing info)
  - Fetch Avatars: WORKS (was broken, already fixed this session — see below)
  - Avatar picker grid in Settings: WORKS
  - Cost estimation: WORKS

## Step 2 — Understand the bug

SYMPTOM:
  When Aliff clicks "Generate Avatar" for a script section, the app shows:
  "HeyGen rejected the audio upload (status 400)."

  This happens at the FIRST step of avatar generation — uploading the
  ElevenLabs MP3 audio to HeyGen's /v3/assets endpoint.

ROOT CAUSE:
  The code in `src/main/avatar/heygen.ts` function `heygenUploadAudio()`
  (around line 326-397) sends the audio as RAW BYTES with Content-Type
  set to the audio mime type (e.g. 'audio/mpeg').

  But HeyGen's /v3/assets endpoint requires `multipart/form-data` with
  a `file` field. This is confirmed by HeyGen's official documentation:

  From https://developers.heygen.com/reference/upload-asset :
    ```
    curl --request POST \
      --url https://api.heygen.com/v3/assets \
      --header 'Content-Type: multipart/form-data' \
      --header 'x-api-key: <api-key>' \
      --form file='@example-file'
    ```

  From https://developers.heygen.com/docs/upload-assets :
    "Standard Upload — POST /v3/assets: Single multipart/form-data request"

  The current code does this WRONG:
    ```ts
    res = await fetch(`${BASE_URL}/v3/assets`, {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': mime,        // <-- WRONG: sends 'audio/mpeg'
        Accept: 'application/json'
      },
      body: new Uint8Array(audioBuffer),  // <-- WRONG: sends raw bytes
      signal: controller.signal
    })
    ```

  It should use multipart/form-data with a `file` field instead.

  Also note: the response field is `asset_id` (not `id`). The current code
  reads `body.data.id` — check if this matches what HeyGen actually returns.
  HeyGen docs show: `{ "data": { "asset_id": "...", "url": "...", ... } }`

## Step 3 — Fix it

THE FIX should be scoped to `src/main/avatar/heygen.ts`, function
`heygenUploadAudio()`. Changes needed:

1. Replace the raw-bytes fetch with a multipart/form-data upload:
   - Use Node.js built-in `FormData` (available in Node 18+, we're on v25.9)
   - Create a `File` or `Blob` from the audioBuffer with the correct mime type
   - Append it as the `file` field
   - Do NOT manually set Content-Type header — let fetch set the multipart
     boundary automatically
   - Keep the X-Api-Key auth header

2. Fix the response parsing if needed:
   - HeyGen returns `{ "data": { "asset_id": "...", ... } }`
   - Current code reads `body.data.id` — change to also check `body.data.asset_id`
   - Handle both defensively (check asset_id first, fall back to id)

3. Keep everything else the same:
   - Same error handling (401, 403, 413, 429, generic)
   - Same size/duration validation
   - Same timeout + AbortController pattern
   - Same function signature and return type

EXAMPLE of what the fixed fetch should look like (pseudocode):

```ts
const formData = new FormData()
// Use Blob with correct mime so HeyGen auto-detects the type
const blob = new Blob([audioBuffer], { type: mime })
formData.append('file', blob, `section-audio.${mime === 'audio/wav' ? 'wav' : 'mp3'}`)

res = await fetch(`${BASE_URL}/v3/assets`, {
  method: 'POST',
  headers: {
    ...headers,
    // Do NOT set Content-Type — fetch sets it with the boundary automatically
    Accept: 'application/json'
  },
  body: formData,
  signal: controller.signal
})
```

And for response parsing:
```ts
const assetId = body?.data?.asset_id ?? body?.data?.id
```

## Step 4 — Also already fixed (DO NOT re-break)

Earlier this session, we already fixed TWO bugs in the same file. Do NOT
revert these fixes:

FIX A — fetchAvatarsPage() pagination query param (line ~226):
  BEFORE: params.set('next_token', nextToken)
  AFTER:  params.set('token', nextToken)

FIX B — fetchAvatarsPage() response parsing (lines ~242-258):
  BEFORE: Expected body.data.avatars (nested)
  AFTER:  Handles body.data as array (what HeyGen actually returns)
          plus body.data.avatars as fallback

These fixes are already in the working tree and tested. Leave them alone.

## Step 5 — Verify

After making the fix:

1. Run `npm run build` — must pass with no TypeScript errors
2. Run `npm run dev` — app should launch
3. Test the fix:
   a. Open a script that has voice audio generated (Phase 1.4 voice works)
   b. Make sure an avatar is selected in Settings → Avatar
   c. Click "Generate Avatar" on a section
   d. It should progress through: uploading → submitted → rendering → downloading
   e. If it works, an MP4 video player should appear for that section
4. If you cannot test end-to-end (no HeyGen key available to you), at minimum:
   - Confirm the build passes
   - Confirm the multipart/form-data request is correctly formed
   - Report what you verified vs what needs Aliff to test

## Rules

- Do NOT commit. Leave changes in the working tree for Aliff to review.
- Do NOT delete files to pass any check.
- Do NOT touch files outside the scope of this fix (only heygen.ts upload function).
- Do NOT change the function signature or return type.
- Do NOT remove or modify the avatar fetch fixes (Fix A and Fix B above).
- If you find other issues while reading the code, REPORT them but do NOT fix
  them in this pass — one fix at a time.
- Say "I decided X because Y" — never claim Aliff approved something.

## Clean-room reminder

Forbidden words (case-insensitive, enforced by pre-commit guard):
  bhb, boltcut, bocalive, sjzn, yzero, bhbcode, bhbapp,
  ai-live-studio-i18n, ailivestudioi18nlogin, bhb-session-token,
  bhb-client-info, bhb-api-auth, @bhb-frontend, ai_live (as URL prefix)

Do NOT use any of these in code, comments, or file names.

## Report back with

1. Exact lines changed in heygen.ts (old vs new)
2. Whether `npm run build` passes
3. Whether you tested the upload end-to-end or only verified the code
4. Any other issues you noticed (report only, don't fix)
