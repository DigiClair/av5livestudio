# AV5LiveStudio

A macOS desktop control room for Avenys AI live commerce. It carries one
operator through a single pipeline — Product → Script → Voice → Avatar → Studio
→ Live — to run an AI-hosted live shopping broadcast.

This is an internal Avenys tool: single user, no login, no billing, no backend,
no database. State lives in local files; API keys live in the macOS Keychain.

> Status: **Phase 1.0 — project skeleton.** The app launches to a Home screen
> with the pipeline stepper and the dark + champagne-gold identity. No
> product / script / voice / avatar / OBS / AI features yet.

## Tech

- Electron + electron-vite (main / preload / renderer split)
- React 18 + TypeScript (strict)
- Tailwind CSS v4, themed from the design tokens in `Context/09_DESIGN_SYSTEM.md`
- Inter + JetBrains Mono, bundled locally (`@fontsource`)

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
src/preload/     typed bridge exposed to the UI as window.av5
src/renderer/    React UI (no Node, no fs, no API SDKs, no secrets)
types/           shared TypeScript types
Context/         planning docs — the source of truth for the project
.githooks/       pre-commit clean-room guard
```

## Security

The renderer runs with `contextIsolation: true`, `nodeIntegration: false`, and
`sandbox: true`. It never touches the filesystem, the Keychain, or any API
directly — all privileged work goes through the `window.av5` bridge into the
main process. See `Context/04_FRAMEWORK_SYSTEM.md` §3.

## Clean room

This project is written from scratch. A pre-commit guard blocks a list of
forbidden terms from entering the codebase. See `CLEAN_ROOM_NOTES.md`.
