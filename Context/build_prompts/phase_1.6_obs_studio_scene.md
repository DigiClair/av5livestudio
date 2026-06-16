# Phase 1.6 — OBS Studio Scene + Preview

**Build prompt for OpenCode.**
Working directory: `/Users/videoavenys/VDOAV5/Vibecode/AV5LiveStudio`

---

## 0. BEFORE YOU START — read these files (in order)

1. `AGENTS.md` (repo root — hard rules)
2. `Context/01_APP_ARCHITECTURE.md` — especially §3 (OBS integration) and §6 (live broadcast flow)
3. `Context/04_FRAMEWORK_SYSTEM.md` — code conventions and folder structure
4. `Context/06_CLEAN_ROOM_RULES.md` — MANDATORY forbidden words
5. `Context/09_DESIGN_SYSTEM.md` — design tokens (build the UI to these)
6. `src/main/obs/controller.ts` — existing OBS connection test (Phase 1.1)
7. `src/main/ipc/index.ts` — existing IPC channels
8. `src/preload/index.ts` — existing preload bridge
9. `src/renderer/App.tsx` — existing screen navigation
10. `src/renderer/components/PipelineStepper.tsx` — existing pipeline spine
11. `types/index.ts` — all existing types

Read ALL of the above before writing any code.

---

## 1. SCOPE

This phase adds the **Studio screen** and the **OBS scene-building engine**.
The app will:

1. Build a 9:16 OBS scene from a completed script (avatar videos + product card + background).
2. Show a **local live preview** of that scene inside the app (polling OBS preview).
3. Start/stop OBS **Virtual Camera** output.

Nothing else. No TikTok RTMP, no comments, no Live Director — those are v2.

### What this phase does NOT include

- No RTMP streaming to TikTok (v2)
- No live comment ingest (v2)
- No AI auto-reply (v2)
- No bundling OBS (it stays a separate installed app)
- No scene transitions or multiple scene switching (v1 is ONE scene)

---

## 2. FILES TO CREATE

### Main process

```
src/main/obs/sceneBuilder.ts    — OBS scene construction (create scene, add sources, layout)
src/main/obs/preview.ts         — Preview image polling from OBS
src/main/obs/connection.ts      — Persistent OBS connection manager (connect/disconnect/reconnect)
src/main/studio/service.ts      — Studio orchestration (build scene from script, manage live state)
```

### Renderer

```
src/renderer/screens/Studio.tsx — The Studio screen (preview + controls)
```

### Build prompt

```
Context/build_prompts/phase_1.6_obs_studio_scene.md  — this file (already exists)
```

---

## 3. FILES TO MODIFY

```
types/index.ts                           — add Studio/Live types (see §7 below)
src/main/obs/controller.ts               — keep as-is (testConnection stays for backward compat)
src/main/ipc/index.ts                    — add studio IPC handlers
src/preload/index.ts                     — add studio bridge methods
src/preload/index.d.ts                   — update type declarations if separate
src/renderer/App.tsx                     — add 'studio' view + navigation
src/renderer/components/PipelineStepper.tsx — add onStudioClick handler
src/renderer/index.html                  — CSP: add any new connect-src if needed (probably not — OBS is localhost ws)
```

**DO NOT** modify or delete `AGENTS.md` or `README.md`.

---

## 4. OBS CONNECTION MANAGER (`src/main/obs/connection.ts`)

Phase 1.1 only tested the connection and disconnected. Phase 1.6 needs a
**persistent connection** that stays open during the Studio session.

Design:

```typescript
// Manages a single persistent OBSWebSocket instance.
// - connect() — opens and holds the connection (reads host/port/password from settings + keychain)
// - disconnect() — cleanly closes
// - isConnected() — returns boolean
// - getObs() — returns the OBSWebSocket instance (throws if not connected)
// - Auto-reconnect on unexpected disconnect (with max 3 attempts)
// - Emits events: 'connected', 'disconnected', 'error'
```

Key rules:
- Read host + port from `settings.json` (already stored: `settings.obs.host` and `settings.obs.port`).
- Read password from Keychain via the existing keychain module (`getSecret('obsPassword')`).
- The connection lives in the main process only. The renderer only sees status (connected/disconnected/error).
- Use the existing `obs-websocket-js` v5.0.8 already installed.

---

## 5. SCENE BUILDER (`src/main/obs/sceneBuilder.ts`)

Builds a single 9:16 OBS scene from a completed script.

### Scene layout (9:16 vertical — 1080×1920)

```
┌─────────────────────┐
│                     │
│   BACKGROUND        │
│   (solid color or   │
│    image source)    │
│                     │
│  ┌───────────────┐  │
│  │               │  │
│  │  AVATAR VIDEO │  │
│  │  (9:16 media  │  │
│  │   source)     │  │
│  │               │  │
│  └───────────────┘  │
│                     │
│  ┌───────────────┐  │
│  │ PRODUCT CARD  │  │
│  │ (image/text   │  │
│  │  overlay)     │  │
│  └───────────────┘  │
│                     │
└─────────────────────┘
```

### Source stack (bottom to top, painter's order):

1. **Background** — solid dark color (#08090A, matching the app bg) or a simple gradient image. Use a `color_source_v3` input type. Fill the full 1080×1920 canvas.

2. **Avatar video** — `ffmpeg_source` (media source) playing the section's MP4 from the avatar pipeline (Phase 1.5). Position it center-upper, sized to fill most of the frame. The video file path comes from the script section's `avatar.path`.

3. **Product card overlay** — For v1, use a `text_gdiplus_v2` source showing the product name + price in clean text, positioned at the bottom of the frame. Keep it simple — a styled text source is enough for v1. Read the product name and price from the script's linked product.

### Functions to implement:

```typescript
interface SceneBuildParams {
  scriptId: string
  sectionId: string          // which section to show first
  canvasWidth: 1080
  canvasHeight: 1920
}

interface SceneBuildResult {
  ok: boolean
  sceneName: string          // the OBS scene name we created
  sourceCount: number
  error?: string
}

async function buildScene(params: SceneBuildParams): Promise<SceneBuildResult>
async function switchSection(sectionId: string): Promise<void>  // swap avatar video source
async function teardownScene(sceneName: string): Promise<void>  // clean up after session
```

### OBS WebSocket calls to use (v5 API):

- `CreateScene` — create the scene
- `CreateInput` — add sources (use `inputKind`: `color_source_v3`, `ffmpeg_source`, `text_gdiplus_v2`)
- `CreateSceneItem` — add input to scene (if CreateInput doesn't auto-add)
- `SetSceneItemTransform` — position and scale each source
- `SetCurrentProgramScene` — make our scene the active one
- `RemoveScene` — cleanup

### Important:
- Scene name should be unique per session: `av5-studio-{scriptId}-{timestamp}`
- If a scene with the same name already exists, delete it first before recreating
- The avatar MP4 file path must be an absolute filesystem path that OBS can read
- For the `ffmpeg_source`, set `is_local_file: true`, `looping: false` (we control playback)
- After building, call `SetCurrentProgramScene` to make it the active scene in OBS

---

## 6. PREVIEW (`src/main/obs/preview.ts`)

Shows the OBS output inside the app.

### Approach: Poll `GetPreviewImage`

The obs-websocket v5 API has `GetPreviewImage` (or `GetCurrentPreviewScene` + `GetSourceScreenshot`).
Poll it at ~5 FPS (every 200ms) while the Studio screen is active.

```typescript
interface PreviewFrame {
  imageData: string   // base64 PNG from OBS
  width: number
  height: number
  timestamp: number
}

// Start polling preview frames and emit them to the renderer.
async function startPreviewPolling(intervalMs?: number): Promise<void>

// Stop polling.
async function stopPreviewPolling(): Promise<void>
```

### Renderer display:
- The Studio screen shows a 9:16 viewport (aspect-ratio constrained container).
- Preview frames arrive as base64 PNG via IPC event (`av5:studio:previewFrame`).
- Display as an `<img>` element with `src="data:image/png;base64,{data}"`.
- When polling is off, show a dark placeholder with "Preview offline" text.

### Performance note:
- 5 FPS is fine for v1 preview. Don't go higher — base64 PNG at 1080×1920 is heavy.
- Consider requesting a downscaled preview if OBS supports it (check `GetSourceScreenshot` `width` param).
- If `GetPreviewImage` is not available in obs-websocket v5, use `GetSourceScreenshot` on the current scene with a reduced width (e.g. 540px wide).

---

## 7. STUDIO SERVICE (`src/main/studio/service.ts`)

The orchestrator that ties everything together.

```typescript
type StudioState =
  | 'idle'           // no session
  | 'connecting'     // connecting to OBS
  | 'building'       // building the scene
  | 'ready'          // scene built, preview showing, virtual cam off
  | 'live'           // virtual camera is running
  | 'error'          // something failed

interface StudioSession {
  scriptId: string
  sectionId: string
  sceneName: string
  state: StudioState
  error?: string
}

async function startSession(scriptId: string, sectionId: string): Promise<StudioSession>
async function stopSession(): Promise<void>
async function goLive(): Promise<{ ok: boolean; error?: string }>    // StartVirtualCam
async function stopLive(): Promise<void>                              // StopVirtualCam
async function switchSection(sectionId: string): Promise<void>        // swap source
function getState(): StudioSession | null
```

### Flow:

1. `startSession()` — connect to OBS → build scene → start preview polling → state = 'ready'
2. `goLive()` — call OBS `StartVirtualCam` → state = 'live'
3. `stopLive()` — call OBS `StopVirtualCam` → state = 'ready'
4. `stopSession()` — stop preview polling → teardown scene → disconnect → state = 'idle'
5. `switchSection()` — update the avatar video source to play a different section's MP4

### Gating:
- A session can only start if the script has `status === 'avatar_ready'` or `'live_ready'`.
- At least ONE section must have `avatar.status === 'ready'`.
- OBS must be reachable (re-test connection before building).

---

## 8. NEW TYPES (`types/index.ts`)

Add these at the end of the file, in a new `/* Studio (Phase 1.6) */` section:

```typescript
/* ------------------------------------------------------------------ */
/* Studio (Phase 1.6 — OBS scene + preview)                           */
/* ------------------------------------------------------------------ */

export type StudioState =
  | 'idle'
  | 'connecting'
  | 'building'
  | 'ready'
  | 'live'
  | 'error'

export interface StudioSession {
  scriptId: string
  sectionId: string
  sceneName: string
  state: StudioState
  sourceCount: number
  error?: string
}

export interface StudioPreviewFrame {
  imageData: string   // base64 PNG
  width: number
  height: number
}

export interface StudioStartParams {
  scriptId: string
  sectionId: string
}
```

Also extend the `Av5Bridge` interface:

```typescript
  studio: {
    start(params: StudioStartParams): Promise<StudioSession>
    stop(): Promise<void>
    goLive(): Promise<{ ok: boolean; error?: string }>
    stopLive(): Promise<void>
    switchSection(sectionId: string): Promise<void>
    getState(): Promise<StudioSession | null>
    onPreviewFrame(callback: (frame: StudioPreviewFrame) => void): () => void
    onStateChange(callback: (session: StudioSession | null) => void): () => void
  }
```

---

## 9. NEW IPC CHANNELS

Add to `src/main/ipc/index.ts`:

```
av5:studio:start         (params: StudioStartParams) -> StudioSession
av5:studio:stop          -> void
av5:studio:goLive        -> { ok, error? }
av5:studio:stopLive      -> void
av5:studio:switchSection (sectionId) -> void
av5:studio:getState      -> StudioSession | null
```

### Events (main → renderer, via webContents.send):

```
av5:studio:previewFrame  (frame: StudioPreviewFrame)
av5:studio:stateChange   (session: StudioSession | null)
```

Register event forwarding the same way avatar progress does (broadcast to all BrowserWindows).

---

## 10. PRELOAD BRIDGE

Add the `studio` object to the `av5` bridge in `src/preload/index.ts`:

```typescript
studio: {
  start: (params) => ipcRenderer.invoke('av5:studio:start', params),
  stop: () => ipcRenderer.invoke('av5:studio:stop'),
  goLive: () => ipcRenderer.invoke('av5:studio:goLive'),
  stopLive: () => ipcRenderer.invoke('av5:studio:stopLive'),
  switchSection: (sectionId) => ipcRenderer.invoke('av5:studio:switchSection', sectionId),
  getState: () => ipcRenderer.invoke('av5:studio:getState'),
  onPreviewFrame: (callback) => {
    const handler = (_e, frame) => { try { callback(frame) } catch {} }
    ipcRenderer.on('av5:studio:previewFrame', handler)
    return () => ipcRenderer.removeListener('av5:studio:previewFrame', handler)
  },
  onStateChange: (callback) => {
    const handler = (_e, session) => { try { callback(session) } catch {} }
    ipcRenderer.on('av5:studio:stateChange', handler)
    return () => ipcRenderer.removeListener('av5:studio:stateChange', handler)
  }
}
```

---

## 11. STUDIO SCREEN (`src/renderer/screens/Studio.tsx`)

### Layout (matching the design system — Context/09):

```
┌──────────────────────────────────────────────────────────┐
│  PipelineStepper (active: 'studio')                      │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  ┌─────────────────────────────────────────────────────┐ │
│  │                                                     │ │
│  │         9:16 PREVIEW VIEWPORT                       │ │
│  │         (OBS preview frames or placeholder)         │ │
│  │                                                     │ │
│  │                                                     │ │
│  │                                                     │ │
│  │                                                     │ │
│  └─────────────────────────────────────────────────────┘ │
│                                                          │
│  ┌─────────────────────────────────────────────────────┐ │
│  │  SECTION SELECTOR  |  STATUS    |  CONTROLS         │ │
│  │  [Section 1 ▼]     |  ● READY  |  [Go Live] [Stop] │ │
│  └─────────────────────────────────────────────────────┘ │
│                                                          │
│  Script info: name, product, language, section count     │
│  OBS status: connected / disconnected                    │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

### Design tokens to follow (from Context/09):
- Background: `bg` (#08090A)
- Preview viewport border: `border` (#23252A), rounded `lg` (12px)
- When live: viewport border changes to `statusLive` (#E0654E) with a subtle glow
- "Go Live" button: `button-danger` style (coral #E0654E) — LIVE is the only place red appears
- "Stop" button: `button-ghost` style
- Section selector: styled dropdown using `surface` + `surfaceHover` colors
- Status chip: `chip-ready` (sage green) when ready, `chip-live` (coral) when live
- All text: `textPrimary` / `textSecondary` / `textMuted` as appropriate
- Pipeline stepper: active = 'studio', completed = 'product', 'script', 'voice', 'avatar'

### Interactions:
- On mount: call `av5.studio.getState()` to check if there's an active session.
- If no session: show a "Start Studio Session" button + script selector dropdown (list scripts with `avatar_ready` or `live_ready` status).
- "Start Session" → `av5.studio.start({ scriptId, sectionId })` → preview begins.
- "Go Live" → `av5.studio.goLive()` → status chip changes to LIVE (coral).
- "Stop Live" → `av5.studio.stopLive()` → back to READY.
- "End Session" → `av5.studio.stop()` → back to idle.
- Section dropdown → `av5.studio.switchSection(sectionId)` → preview updates.

### Navigation:
- Back button returns to Script Editor or Home.
- PipelineStepper: add `onStudioClick` prop.

---

## 12. PIPELINE STEPPER UPDATE

Add `onStudioClick` prop to `PipelineStepper`:

```typescript
interface PipelineStepperProps {
  active?: StageId
  onProductClick?: () => void
  onScriptClick?: () => void
  onStudioClick?: () => void   // NEW
}
```

The 'studio' step becomes clickable when this handler is provided.

---

## 13. APP NAVIGATION UPDATE

In `src/renderer/App.tsx`:

- Add `'studio'` to the `View` union type.
- Add a Studio view route that renders the `<Studio>` screen.
- Pass navigation callbacks for back/settings navigation.

---

## 14. SECURITY + CLEAN ROOM

### Security (non-negotiable):
- All OBS communication stays in the main process.
- The renderer never touches obs-websocket-js directly.
- OBS password stays in Keychain (already set up in Phase 1.1).
- File paths for avatar videos are resolved in the main process; the renderer only sees base64 preview frames.
- Validate all renderer input (scriptId, sectionId) in IPC handlers.

### Clean room (mandatory):
- **FORBIDDEN WORDS** (case-insensitive, must not appear in any file):
  `bhb`, `boltcut`, `bocalive`, `sjzn`, `yzero`, `bhbcode`, `bhbapp`,
  `ai-live-studio-i18n`, `ailivestudioi18nlogin`, `bhb-session-token`,
  `bhb-client-info`, `bhb-api-auth`, `@bhb-frontend`, `ai_live` as URL prefix.
- Use OUR naming: `avatar` (not figure), `voice` (not dubbing), `broadcast`/`studio` (not live_cast).
- Do NOT read from or reference `~/Desktop/BocaLive Final Research/`.

### DON'T DELETE TO PASS:
If the pre-commit guard blocks a commit, STOP and report the blocker.
Do NOT delete or modify AGENTS.md, README.md, or the guard script to bypass it.

---

## 15. VERIFICATION CHECKLIST

Before reporting done, verify ALL of these:

1. `npm run build` passes with zero errors.
2. `bash .githooks/pre-commit` passes (no clean-room violations).
3. The app launches with `npm run dev` and shows the Studio step in the pipeline.
4. Studio screen renders with correct design tokens (dark bg, gold accents, 9:16 viewport).
5. If OBS is not running: Studio shows a clear "OBS not connected" state with guidance.
6. If OBS IS running: Start Session connects, builds a scene, and shows preview frames.
7. "Go Live" starts the OBS virtual camera (verifiable in macOS System Preferences → Cameras).
8. "Stop Live" stops the virtual camera.
9. "End Session" tears down the scene and disconnects cleanly.
10. Section switching updates the avatar video source in OBS.
11. Pipeline stepper shows 'studio' as active when on the Studio screen.
12. No secrets in code, no secrets in staged files.

---

## 16. STOP BEFORE COMMITTING

**Do NOT commit.** Stop after building and verifying, then report:
1. What you built (files created/modified, with brief description).
2. What you verified (which checklist items passed).
3. What you could NOT verify (e.g., if OBS wasn't running for live testing).
4. Any decisions you made and why.
5. Any issues or concerns.

I (VDOAV5) will do light QA, then Aliff will test, then we commit together.

---

## 17. REPORTING FORMAT

When done, report in this format:

```
PHASE 1.6 BUILD REPORT
======================

FILES CREATED:
  - path/to/file — description

FILES MODIFIED:
  - path/to/file — what changed

VERIFICATION:
  [x] npm run build passes
  [x] pre-commit guard passes
  [x] App launches, Studio screen renders
  [ ] OBS scene build (requires OBS running — could not test)
  [ ] Virtual camera (requires OBS running — could not test)
  ...

DECISIONS:
  - "I chose X because Y"

CONCERNS:
  - anything notable
```

Write "I decided X because Y" — never "you approved X".
