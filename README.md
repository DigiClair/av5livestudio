# AV5LiveStudio

A macOS desktop control room for Avenys AI live commerce. It carries one
operator through a single pipeline — Product → Script → Voice → Avatar → Studio
→ Live — to run an AI-hosted live shopping broadcast.

This is an internal Avenys tool: single user, no login, no billing, no backend,
no database. State lives in local files; API keys live in the macOS Keychain.

> Status: **v1 in progress — Phase 1.3 complete (script generation).**
> Working today: Settings with secure API-key storage + OBS/WaveSpeed connection
> tests; a structured skincare Product Library (local JSON, claim-safety fields);
> and AI Script Generation from a product via an OpenAI-compatible LLM
> (claim-safe, English / Bahasa Malaysia), with an editable section editor.
> Next: Phase 1.4 — voice (ElevenLabs). Not built yet: voice, avatar, OBS scene
> composition / live preview. See `Context/03_PROGRESS_TRACKER.md` for live status.

## Tech

- Electron + electron-vite (main / preload / renderer split)
- React 18 + TypeScript (strict)
- Tailwind CSS v4, themed from the design tokens in `Context/09_DESIGN_SYSTEM.md`
- Inter + JetBrains Mono, bundled locally (`@fontsource`)
- obs-websocket-js (OBS control); OpenAI-compatible REST for the LLM

## Providers (configured by the operator)

- LLM / script — any OpenAI-compatible endpoint (base URL + model set in Settings).
  openagentic.id was the intended provider; if unreachable, any compatible
  provider works (e.g. Xiaomi MiMo v2.5). Key in Keychain; baseUrl/model in settings.
- Voice — ElevenLabs (Phase 1.4, not wired yet)
- Avatar — HeyGen (Phase 1.5, not wired yet)
- WaveSpeed — alternative aggregator for voice/avatar (key + test only so far)

## Requirements

- macOS
- Node.js (LTS recommended) and npm

## Install

```sh
npm install
```

## Run (development)

```sh
npm run dev
```

Launches the app with hot reload. The window opens to the Home screen.

## Build / typecheck

```sh
npm run build      # typecheck + bundle main, preload, renderer
npm run typecheck  # typecheck only
```

## Project layout

```
src/main/        Electron main process (privileged work lives here)
  keychain/      secure API-key storage (macOS Keychain via safeStorage)
  storage/       atomic JSON storage (settings, products, scripts)
  obs/           OBS connection controller (obs-websocket-js)
  wavespeed/     WaveSpeed key connection test
  ai/            LLM wrapper + claim-safe script prompt + generate flow
  ipc/           named IPC handlers (documented in ipc/README.md)
src/preload/     typed bridge exposed to the UI as window.av5
src/renderer/    React UI (no Node, no fs, no API SDKs, no secrets)
  screens/       Home, Settings, ProductLibrary, ScriptEditor
  components/    PipelineStepper and shared UI
types/           shared TypeScript types
Context/         planning docs — the source of truth for the project
.githooks/       pre-commit clean-room guard
```

User data (NOT in the repo) lives in `~/Library/Application Support/av5livestudio/`:
secure key blobs, `settings.json`, `products/<id>.json`, `scripts/<id>.json`.

## Security

The renderer runs with `contextIsolation: true`, `nodeIntegration: false`, and
`sandbox: true`. It never touches the filesystem, the Keychain, or any API
directly — all privileged work goes through the `window.av5` bridge into the
main process. See `Context/04_FRAMEWORK_SYSTEM.md` §3.

## Clean room

This project is written from scratch. A pre-commit guard blocks a list of
forbidden terms from entering the codebase. See `CLEAN_ROOM_NOTES.md`.
