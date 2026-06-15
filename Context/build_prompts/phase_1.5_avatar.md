Context: Phases 1.0-1.4 are DONE, committed, approved. The app launches to
Home (dark + champagne-gold, pipeline stepper); Settings stores API keys
(Script LLM via OpenAI-compatible endpoint, ElevenLabs, HeyGen, WaveSpeed) +
OBS password in the macOS Keychain behind the typed window.av5 bridge; the
Product Library has 3 real Avenys skincare products; the Script Editor
generates and saves claim-safe scripts (EN + Bahasa Malaysia); per-section
voice generates via ElevenLabs and plays back through the av5audio:// custom
protocol. Latest commit: 6b6131f. Working tree clean.

This is Phase 1.5: AVATAR (HeyGen). Convert each script section's voice into
a lip-synced avatar video, previewable per section in the Script Editor.
We use HeyGen's pre-rendered video pipeline (NOT the streaming avatar API):
submit a job, poll until complete, download the MP4, save locally, play
in-app. The avatar speaks Aliff's ElevenLabs voice — we upload the existing
section MP3 to HeyGen as an asset and pass `audio_asset_id` so the lip-sync
matches the same voice he heard in voice preview.

WORKING DIRECTORY:
  /Users/videoavenys/VDOAV5/Vibecode/AV5LiveStudio/

READ FIRST (source of truth):
  AGENTS.md
  Context/01_APP_ARCHITECTURE.md     (§4 AI service layer; avatar wrapper)
  Context/02_UI_CONTEXT.md           (Script Editor; per-section preview)
  Context/03_PROGRESS_TRACKER.md     (Phase 1.5 acceptance)
  Context/04_FRAMEWORK_SYSTEM.md     (AI wrapper §6, storage §5, IPC, done-rules)
  Context/05_PRODUCT_WORKFLOW.md     (script -> voice -> avatar handoff)
  Context/06_CLEAN_ROOM_RULES.md
  Context/09_DESIGN_SYSTEM.md
  src/main/voice/protocol.ts         (av5audio:// — mirror this for av5video://)
  src/main/voice/service.ts          (provider-routing pattern to mirror)
  src/main/voice/elevenlabs.ts       (test/list/synthesize pattern to mirror)
  src/main/storage/audio.ts          (atomic file storage pattern to mirror)
  src/renderer/index.html            (CSP — must be extended for av5video:)

REMINDERS (AGENTS.md hard rules):
  - Security: contextIsolation true / nodeIntegration false / sandbox true.
    Renderer never touches fs / Keychain / network directly — all via window.av5
    to main. HeyGen key is read ONLY in main (from Keychain), never sent to the
    renderer, never logged. Renderer only set/clear/status.
  - Clean room: forbidden words enforced. Our own naming.
  - If the guard blocks a commit, STOP and report — never delete to pass.
  - Say "I decided X because Y"; don't claim Aliff approved anything.
  - One phase only. Stop after Phase 1.5 is verified. No OBS scene work yet.
  - Build must pass: `npm run build` clean (typecheck + bundle all 3 layers).

GOAL OF THIS PHASE:
  Aliff opens a script that has voice-ready sections, picks an avatar in
  Settings, sees a clear cost estimate per section, clicks "Generate Avatar"
  on a section. The app uploads the section's ElevenLabs MP3 to HeyGen,
  submits a video job (Avatar V if eligible else Avatar IV; 1080p; 9:16 with
  audio_asset_id), polls until complete, downloads the MP4, saves it locally,
  and plays it inline. He can also generate ALL sections at once. The script
  status advances to "Avatar Ready" when every voice-ready section has avatar
  video. A clear preview/badge shows the chosen avatar.

============================================================
PART A — HeyGen WRAPPER (active provider; main process only)
============================================================

A1. New file: `src/main/avatar/heygen.ts`. This is the ONLY place that calls
    HeyGen. The `heygen` keychain slot already exists from Phase 1.1 — DO NOT
    re-add it to the allow-list.

A2. Auth header pattern — make it future-OAuth-friendly:
        async function heygenAuthHeaders(): Promise<Record<string, string>> {
          const key = await readSecretValue('heygen')
          if (!key) throw new HeyGenError('HeyGen key not set...')
          // Future-friendly: if/when an OAuth token is added, return
          // { Authorization: 'Bearer ...' } here instead. The rest of the
          // wrapper stays unchanged.
          return { 'X-Api-Key': key }
        }
    Use this helper in every request. Note the header is `X-Api-Key`
    (capital X, A, K — HeyGen's official spec).

A3. Base URL: `https://api.heygen.com`. All requests use Content-Type:
    application/json (except A6 raw asset upload).

A4. `heygenTest()` — Settings "Test connection" button:
    - GET https://api.heygen.com/v1/user/me  (per HeyGen's quick-verification
      example) OR `/v3/users/me` (official docs reference). PICK whichever
      returns 200 with the API key Aliff has, and REPORT which one you used.
    - Success body shape: `{ code: 100, data: { billing_type, wallet?,
      subscription?, usage_based?, ... } }`
    - Result interpretation:
        ok: true with note "Connected to HeyGen (<billing_type>)."
            (Optionally include wallet/subscription remaining balance if you
            can extract it cleanly — Aliff said this is OPTIONAL, so include
            it only if the response has it without complex parsing.)
        ok: false reason "Invalid HeyGen key" on 401.
        ok: false reason "HeyGen denied access" on 403.
        ok: false reason "Could not reach HeyGen..." on network/timeout.
    - Timeout: 15s.

A5. `heygenListAvatars()` — fetch available avatars for the picker:
    - GET https://api.heygen.com/v3/avatars
    - Pagination: HeyGen default 20, max 50. Use `limit=50` and follow
      `next_token` until either `has_more === false` or 100 results
      accumulated (cap so the picker stays manageable).
    - Make TWO calls: `?ownership=private` first, then `?ownership=public`,
      and concatenate. Private avatars at the top of the merged list.
    - Filter: only show avatars where `status === 'completed'` AND
      `consent_status === 'approved'`.
    - For each avatar, ALSO fetch its first look's engine eligibility:
        GET /v3/avatars/looks/{look_id}  -> supported_api_engines
      so the picker can flag "Avatar V" eligibility. If looks aren't
      directly returned with the avatar group, you can EITHER (a) skip the
      eligibility check at list time and check on-the-fly at generate time,
      OR (b) eagerly resolve it. Pick whichever keeps the list fetch under
      ~3 seconds. REPORT your choice.
    - Return simplified list:
        { avatarId: string,           // HeyGen avatar/look id used at generate
          name: string,
          gender?: string,
          previewImageUrl?: string,
          ownership: 'public'|'private',
          defaultVoiceId?: string,
          supportsAvatarV?: boolean    // optional, used to flag "V-eligible"
        }[]
    - Cache in main module memory (clear on app restart).
      `forceRefresh: true` to re-fetch.
    - Timeout per call: 20s.

A6. `heygenUploadAudio(audioBuffer: Buffer, mime: 'audio/mpeg' | 'audio/wav')`
    — upload our ElevenLabs MP3 as an asset for lip-sync:
    - POST https://api.heygen.com/v3/assets   (per official limits doc;
      endpoint is `/v3/assets`, NOT `/v1/asset`)
    - Content-Type: matches `mime` (audio/mpeg for our ElevenLabs MP3)
    - Body: raw audio bytes. NOT multipart/form-data — HeyGen's API takes
      raw bytes here (the docs frame it as a "direct" upload). REPORT the
      exact request shape if HeyGen returns an error suggesting otherwise;
      the fallback is multipart with `file` field.
    - Headers: X-Api-Key + Content-Type
    - Response shape: `{ data: { id: string, ... } }`  -> return the asset id
      as the `audio_asset_id` for the create-video call.
    - Size cap: HeyGen limit is 32 MB for `/v3/assets`. Refuse client-side
      with "Audio is too large to upload (>32 MB). Re-generate the section
      voice or shorten the script." — our 30-90s ElevenLabs MP3s should be
      << 1 MB, so this is a sanity guard, not a real bottleneck.
    - Audio length cap: HeyGen avatar input is max 10 minutes. Our sections
      are short — but reject client-side if the MP3 duration > 600 seconds
      (read from the section.voice manifest if durationMs is present;
      otherwise let HeyGen reject and surface the error).
    - Timeout: 60s.

A7. `heygenCreateVideo(args: {
       avatarId, audioAssetId, aspectRatio, useAvatarV?, title?
    })` — submit the render job:
    - POST https://api.heygen.com/v3/videos
    - Body:
        {
          "type": "avatar",
          "avatar_id": "<avatarId>",
          "audio_asset_id": "<audioAssetId>",
          "aspect_ratio": "9:16",         // from settings; default 9:16
          "resolution": "1080p",          // 1080p default for v1
          "output_format": "mp4",
          "title": "AV5LiveStudio - <scriptTitle> - <sectionType>"
          // engine: omit for Avatar IV (the v3 default), OR include
          //   { "type": "avatar_v" } when useAvatarV is true.
        }
    - Engine choice: if `useAvatarV === true` AND we know the look supports
      it, include `engine: { type: 'avatar_v' }`. Otherwise omit (defaults
      to Avatar IV). Don't pass `engine: { type: 'avatar_iv' }` — the docs
      frame Avatar IV as the implicit default; safer to omit.
    - Idempotency: include header `Idempotency-Key: <uuid-v4>` so a retry
      with the same key inside 24h replays the original response. Generate
      the UUID per call.
    - Response: `{ data: { video_id, status, output_format } }` -> return video_id.
    - Timeout: 30s for the submit (rendering happens async).

A8. `heygenGetVideo(videoId: string)` — poll status:
    - GET https://api.heygen.com/v3/videos/{video_id}
    - Response shape:
        { data: {
            id, title, created_at, completed_at,
            video_url,            // public mp4 URL when complete
            thumbnail_url, duration,
            failure_code?, failure_message?
        } }
    - Status interpretation: `video_url` populated AND `completed_at` set =
      complete. `failure_code` set = failed. Otherwise still pending.
    - Timeout per poll call: 15s.

A9. `heygenDownloadVideo(videoUrl: string)` — fetch the rendered MP4:
    - Plain GET, no auth header (URL is signed by HeyGen).
    - Stream to a Buffer; reject if size > 200 MB (sanity cap).
    - Timeout: 120s.

A10. `heygenGenerateAvatarVideo(args: {
       avatarId, useAvatarV, audioBuffer, audioMime, title, aspectRatio
     })` — orchestration helper that does the full flow:
     1. uploadAudio -> assetId
     2. createVideo(avatarId, assetId, aspectRatio, useAvatarV) -> videoId
     3. poll getVideo every 5s, max 10 minutes
     4. downloadVideo(video_url) -> Buffer
     5. return { videoBuffer, mime: 'video/mp4', durationMs?, heygenVideoId,
                 heygenAssetId, engineUsed: 'avatar_iv' | 'avatar_v' }
     Surface progress via an optional progress callback (used by D2 below).

A11. Errors all flow through a `HeyGenError` class with friendly messages:
     - 401 -> "HeyGen rejected the key. Check it in Settings."
     - 403 -> "HeyGen denied access (account or plan issue)."
     - 429 -> "HeyGen is rate-limiting (too many concurrent jobs).
              Try again in a moment." (respect `Retry-After` header)
     - 400 with engine error -> "This avatar doesn't support Avatar V.
              Falling back to Avatar IV." Then RETRY ONCE with `useAvatarV:
              false`. Don't surface this error to the user if the retry
              succeeds; just note it in the result `engineUsed: 'avatar_iv'`.
     - render timeout (>10 min) -> "HeyGen took too long to render this
              section. Try again, or split the section into smaller pieces."
     - quota / wallet exhausted -> "HeyGen wallet is empty.
              Top up at https://app.heygen.com to continue." (recognize this
              from the response body; the exact code may be `out_of_credits`
              or similar — report what you see).

============================================================
PART B — STORAGE: section video files alongside the script + audio
============================================================

B1. New file: `src/main/storage/video.ts` — mirror `audio.ts` exactly:
    Layout: `~/Library/Application Support/av5livestudio/video/<scriptId>/<sectionId>.mp4`
    Atomic writes, 0o700 dirs, 0o600 files. Path-traversal guard (only
    `[A-Za-z0-9_-]+` ids). Helpers: `videoFilePath`, `writeSectionVideo`,
    `deleteSectionVideo`, `deleteScriptVideoDir`, `resolveProtocolPath`.

B2. Extend the script schema with a per-section avatar manifest:
        section.avatar = {
          status: 'none' | 'uploading' | 'rendering' | 'downloading' | 'ready' | 'error',
          provider: 'heygen',
          avatarId: string,            // which avatar look was used
          avatarName: string,           // cached display label
          aspectRatio: '9:16' | '16:9' | '1:1',
          resolution: '720p' | '1080p',
          engineUsed: 'avatar_iv' | 'avatar_v' | null,
          path: string | null,          // absolute path to the local mp4
          heygenVideoId: string | null,
          heygenAssetId: string | null,
          durationMs: number | null,
          generatedAt: string | null,
          error?: string | null
        }
    Bump the script `schemaVersion` (2 -> 3). One-shot migration on read:
    fill `avatar = { status: 'none', ... }` for older scripts.

B3. Aggregate script status — extend the existing chain:
    Draft -> Generated -> VoiceReady -> AvatarReady
    Rules:
    - 'avatar_ready' requires (a) every section has voice.status==='ready'
      AND (b) every section has avatar.status==='ready'.
    - If any section's avatar is 'uploading'/'rendering'/'downloading'/
      'error'/'none' (and the script was previously avatar_ready), drop
      back to 'voice_ready'.
    - Mirror the `recomputeAggregateStatus` helper in storage/scripts.ts.

B4. Cleanup: deleting a script must also delete its `video/<scriptId>/` dir.
    Deleting/regenerating one section's avatar replaces just that one mp4.

============================================================
PART C — av5video:// CUSTOM PROTOCOL (renderer playback)
============================================================

C1. New file: `src/main/avatar/protocol.ts` — mirror `voice/protocol.ts`:
    `av5video://<scriptId>/<sectionId>.mp4`
    Same path-grammar guard, only `.mp4` extension. Two functions:
    `registerAv5VideoPrivilege()` (call BEFORE app.whenReady) — privileges:
      { standard: true, secure: true, supportFetchAPI: true, stream: true,
        bypassCSP: false }
    `registerAv5VideoHandler()` (call after app.whenReady) — streams from
    `userData/video/<scriptId>/<sectionId>.mp4` with `Content-Type: video/mp4`
    and `Cache-Control: no-store`.
    Wire both into `src/main/index.ts` next to the existing av5audio: lines.

C2. **CRITICAL — extend the renderer CSP.** In `src/renderer/index.html`,
    `media-src` currently allows `'self' av5audio:`. Add `av5video:`:
        media-src 'self' av5audio: av5video:;
    Without this, the file saves and the protocol handler returns 200, but
    the <video> element silently refuses to play. (See project skill —
    this is the Phase 1.4 lesson learned.)

============================================================
PART D — IPC + PRELOAD BRIDGE
============================================================

D1. New IPC channels:
    `av5:avatar:test`         -> probes HeyGen.
    `av5:avatar:listAvatars`  -> { ok, avatars, reason? }
    `av5:avatar:estimate`     -> args { scriptId, sectionId? }.
                                  Returns COST ESTIMATE (Part E1).
                                  If sectionId omitted -> estimate for the
                                  whole script's voice-ready sections.
    `av5:avatar:generate`     -> args { scriptId, sectionId }.
                                  Returns { ok, sectionAvatar, message? }.
    `av5:avatar:generateAll`  -> args { scriptId }. Sequential, persists
                                  after each. ONLY processes sections where
                                  voice.status === 'ready' (skip the rest
                                  with a clear reason). Returns
                                  { results: [...] }.
    `av5:avatar:videoPath`    -> { url: 'av5video://...' | null,
                                  format: 'mp4' | null }
    `av5:avatar:clear`        -> deletes the video file + resets manifest.

D2. Mid-generation progress events — IPC EVENT channel
    `av5:avatar:progress` that main emits during long renders:
      { scriptId, sectionId, phase: 'uploading'|'submitted'|'rendering'|'downloading',
        elapsedSeconds: number }
    Renderer subscribes via the preload bridge (e.g.
    `window.av5.avatar.onProgress(callback)`). If this is more than a small
    lift, NOTE it and skip — basic generate IPC alone is acceptable for v1.

D3. Update `src/preload/index.ts` typed bridge with the `avatar` namespace.

============================================================
PART E — COST ESTIMATION (Aliff explicitly asked for this)
============================================================

E1. New file: `src/main/avatar/pricing.ts` — pure (no I/O), exports:
        // Per-second rates from HeyGen Self-Serve Pricing (USD, 1080p):
        //   Photo Avatar:   $0.05  /sec
        //   Digital Twin:   $0.0667/sec
        //   Studio Avatar:  $0.0667/sec
        //   (All double the rate above for 4K — we use 1080p in v1.)
        // Avatar-type detection: from the avatar list, the `type` field is
        //   one of `photo_avatar`, `digital_twin`, `studio_avatar` etc.
        //   If unknown, use the most-common rate ($0.0667/sec) and
        //   FLAG estimate.confidence = 'approximate'.

        export interface CostEstimate {
          avatarType: 'photo_avatar' | 'digital_twin' | 'studio_avatar' | 'unknown'
          resolution: '720p' | '1080p'
          seconds: number
          ratePerSecondUsd: number
          totalUsd: number
          confidence: 'exact' | 'approximate'
        }

        export function estimateSectionCost(args: {
          avatarType: string,
          resolution: '720p'|'1080p',
          durationSeconds: number
        }): CostEstimate
        export function estimateScriptCost(sections: Array<{
          avatarType: string,
          durationSeconds: number
        }>, resolution: '720p'|'1080p'): {
          sections: CostEstimate[],
          totalUsd: number
        }

E2. UI surfacing: in the Script Editor, show the per-section estimate
    INLINE on each section row (below the avatar status chip), e.g.
        "≈ $1.50 (Studio Avatar · 30 sec · 1080p)"
    AND show a TOTAL on the "Generate Avatar for All Sections" button:
        "Generate Avatar for All Sections (≈ $7.50)"
    The estimate uses each section's voice.durationMs (already stored from
    Phase 1.4) IF present. If durationMs is missing for a section
    (durationMs is optional — Phase 1.4 stores it as null in the manifest),
    estimate from MP3 byte count using a constant ratio (rough but useful):
    `seconds ≈ bytes / (16 * 1024)`  (~128 kbps MP3, mono)
    AND mark the row's estimate `confidence: 'approximate'` (show with a
    lighter tone or asterisk).

E3. Confirmation modal: when Aliff clicks "Generate Avatar for All", show
    a small confirm dialog:
        ┌──────────────────────────────────────┐
        │ Generate avatars for 5 sections      │
        │                                      │
        │ Estimated cost: ≈ $7.50              │
        │ Avatar: <name>                       │
        │ 1080p · 9:16 · MP4                   │
        │                                      │
        │           [Cancel]  [Generate]       │
        └──────────────────────────────────────┘
    For SINGLE-section generation, no modal — just inline cost shown next
    to the button so it's obvious before clicking.

============================================================
PART F — SETTINGS UI: AVATAR
============================================================

F1. New "Avatar" group in Settings (place AFTER "Voice & Audio"):
    - HeyGen API key row (key already exists — reuse the existing pattern;
      ensure it's reachable in this group too OR add a clear "key managed
      in API Keys section" pointer if it lives elsewhere in the screen).
    - "Test connection" button -> calls heygenTest()
    - **Avatar picker:** "Fetch avatars" button -> grid/list of avatars
      with preview thumbnail + name + ownership badge ("Yours" for private).
      Avatars where `supportsAvatarV: true` get a small gold "V" badge so
      Aliff can see which ones get the better engine.
      Click to select. Selected avatar shown at the top of the group with
      preview + name so it's clear what's active.
    - Aspect ratio: dropdown (`9:16` default, `16:9`, `1:1`).
    - Resolution: dropdown (`1080p` default, `720p`).
    - **Engine preference:** "Use Avatar V when supported" toggle — DEFAULT
      ON. When ON, generates with Avatar V for V-eligible avatars and falls
      back to Avatar IV for the rest. When OFF, always uses Avatar IV.

F2. Settings shape (non-secret -> settings.json):
        avatar: {
          provider: 'heygen',
          heygen: {
            avatarId: string,
            avatarName: string,
            avatarType?: 'photo_avatar' | 'digital_twin' | 'studio_avatar',
            aspectRatio: '9:16' | '16:9' | '1:1',  // default '9:16'
            resolution: '720p' | '1080p',           // default '1080p'
            preferAvatarV: boolean                   // default true
          }
        }
    Default avatarId: empty (forces Aliff to pick before generating).

F3. Validation: if generate is attempted without an avatar selected, error:
    "Pick a HeyGen avatar in Settings first." Don't make him hunt.

============================================================
PART G — SCRIPT EDITOR: PER-SECTION AVATAR PREVIEW
============================================================

G1. Each section card already has a Voice control row from Phase 1.4. Add a
    PARALLEL Avatar row below it:
      - Status chip: "No avatar" / "Uploading audio..." / "Rendering..." /
                     "Downloading..." / "Ready" / "Error" (use the same
                     color tokens as voice: gold = working, sage = ready,
                     coral = error)
      - Inline cost estimate: "≈ $1.50 (Studio Avatar · 30 sec · 1080p)"
        (shown when status is 'none' or 'error', before clicking Generate)
      - Buttons:
          [ Generate Avatar ]    when status 'none'/'error' AND
                                 voice.status === 'ready'.
                                 If voice not ready: button DISABLED with
                                 tooltip "Generate voice for this section
                                 first."
          [ ▶ Play ] [ Regenerate ] [ Clear ]   when status 'ready'
          [ ⌛ <phase>... ]    while in flight (use IPC progress phase if
                              available; otherwise "Generating...")
      - Video plays inline (HTML5 <video controls width=240 class="...">).
        Only one media plays at a time — extend the existing pause-others
        registry to cover BOTH <audio> AND <video>.
      - Show avatar name + engine + aspect ratio + resolution under buttons:
          "Anna · Avatar V · 9:16 · 1080p · mp4"

G2. Toolbar above the section list — add a SECOND primary-style button row
    next to / under "Generate Voice for All Sections":
      [ Generate Avatar for All Sections (≈ $7.50) ]
    Only ONE gold primary at a time:
      - Any section voice not ready -> "Generate Voice for All" is gold
      - Else any section avatar not ready -> "Generate Avatar for All" gold
      - Else all ready -> sage "Avatar Ready" pill, no gold buttons
    Clicking "Generate Avatar for All" opens the confirmation modal (E3).

G3. UI guard for empty avatar selection: per-section "Generate Avatar"
    buttons disabled with tooltip "Pick a HeyGen avatar in Settings (Avatar
    group) first." Add a "Choose avatar" link that opens Settings.

G4. NO mismatch warning needed for avatar (language is already handled at
    the voice stage; avatar just lip-syncs to the audio we hand it).

============================================================
PART H — SECRETS / GIT HYGIENE
============================================================

H1. STOP BEFORE COMMITTING. Run `git diff --cached` and `git status` and
    confirm:
      - No HeyGen / ElevenLabs / Script-LLM key value is staged.
      - No `secure/` blob, no `*.bin`, no settings.json, no userData paths.
      - `video/` directory added to `.gitignore` (mirror the `audio/` line).
    Then VDOAV5 will verify and Aliff will give the commit go-ahead.

H2. Don't refactor anything outside Phase 1.5 scope. No surprise dependency
    bumps. Don't touch the design tokens. Touch the voice code only where
    NEEDED — e.g. extending the pause-others registry to cover <video>.

============================================================
ACCEPTANCE — Phase 1.5 is done when ALL of these are true:
============================================================
  1. Settings has an "Avatar" group: HeyGen "Test connection" works (Aliff
     tests with his real key), avatar picker populated by "Fetch avatars"
     (private avatars at top, public presets below, status:completed +
     consent:approved only, "V" badges on Avatar-V-eligible looks),
     aspect ratio + resolution dropdowns (defaults 9:16 / 1080p),
     "Use Avatar V when supported" toggle (default ON), and the selected
     avatar shown with thumbnail + name.
  2. In the Script Editor, each VOICE-READY section shows an avatar status
     chip + inline cost estimate. Generating ONE section uploads the
     section's ElevenLabs MP3 to HeyGen, submits a video job (Avatar V if
     supported else IV; 1080p; 9:16; audio_asset_id), polls until complete,
     downloads the MP4 to userData/video/, and plays inline. Regenerate
     replaces. Clear removes. Persists across app restarts. Voice <audio>
     and avatar <video> share the "only-one-plays-at-a-time" rule.
  3. Sections without voice ready cannot generate avatar (button disabled,
     clear tooltip).
  4. "Generate Avatar for All Sections" shows a confirm modal with total
     cost estimate, runs sequentially, persists after each, skips
     voice-not-ready sections with clear reasons, and the script status
     advances to "Avatar Ready" only when every section has both voice
     AND avatar ready.
  5. Custom `av5video://` protocol is registered (privilege before
     app.whenReady, handler after) and the renderer CSP `media-src` allows
     it. The <video> element actually plays.
  6. Cost estimates appear inline on each section AND on the "Generate
     Avatar for All" button. Approximate estimates (when durationMs is
     missing) are visually distinguished.
  7. No secrets in git. `video/` dir handling is correct (deleted with
     script, individually replaceable, in .gitignore). `npm run build` is
     clean. Pre-commit guard passes.
  8. `git status` is clean after the phase except for the staged Phase 1.5
     files. STOP before committing — VDOAV5 will check, then Aliff approves.

REPORT BACK with:
  - Which test endpoint you used (A4) and what billing_type/info you saw
    in your test (you can use a placeholder if not testable from your end).
  - The exact request shapes for asset upload (A6) and create-video (A7).
  - Whether you eagerly resolved Avatar V eligibility or check at gen time (A5).
  - Whether you implemented the IPC progress events (D2) or skipped them.
  - Confirmation that av5video:// custom protocol is wired AND the CSP
    media-src directive includes av5video: (per the Phase 1.4 lesson).
  - The list of new/changed files.
  - Output of `npm run build` (last ~20 lines).
  - Output of `git status` and `git diff --cached --stat`.
  - Anything you decided unilaterally — with "I decided X because Y".
  - Anything blocked or that you skipped, with reasons.
