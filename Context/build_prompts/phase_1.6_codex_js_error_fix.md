# AV5LiveStudio — JavaScript Runtime Error Debugging

I'm running an Electron + Vite + React + TypeScript desktop app called AV5LiveStudio. I'm getting a JavaScript error at runtime. I'm pasting a screenshot of the error alongside this prompt.

## What happened
- The app builds successfully (npm run build passes with no errors)
- The app launches with `npm run dev`
- When I navigate to the Studio screen and click "Start Studio Session", a red error text appears on screen
- The error message says something about a JavaScript runtime error

## Project structure
```
/Users/videoavenys/VDOAV5/Vibecode/AV5LiveStudio/
├── src/main/              ← Electron main process (Node.js)
│   ├── obs/               ← OBS WebSocket connection, scene builder, preview
│   │   ├── controller.ts  ← OBS test connection (Phase 1.1, Settings screen)
│   │   ├── connection.ts  ← Persistent OBS connection manager (Phase 1.6)
│   │   ├── sceneBuilder.ts ← Builds OBS scene with sources
│   │   └── preview.ts     ← Polls OBS for preview frames
│   ├── studio/
│   │   └── service.ts     ← Studio session orchestrator
│   ├── ipc/index.ts       ← IPC handlers (main ↔ renderer)
│   ├── keychain/          ← macOS Keychain for secrets
│   ├── storage/           ← File-based storage (products, scripts, settings)
│   └── index.ts           ← Electron main entry
├── src/preload/index.ts   ← Preload bridge (window.av5 API)
├── src/renderer/          ← React frontend (Vite + Tailwind)
│   ├── screens/
│   │   ├── Home.tsx
│   │   ├── Studio.tsx     ← The screen where the error happens
│   │   ├── Settings.tsx
│   │   ├── ProductLibrary.tsx
│   │   └── ScriptEditor.tsx
│   ├── components/
│   │   └── PipelineStepper.tsx
│   └── App.tsx
├── types/index.ts         ← Shared types
├── electron.vite.config.ts
└── package.json
```

## Key technical details
- Build tool: electron-vite with externalizeDepsPlugin() (Node modules are externalized, not bundled)
- obs-websocket-js v5+ — uses named export: `import { OBSWebSocket } from 'obs-websocket-js'`
- OBS connects via WebSocket to localhost:4455
- OBS password stored in macOS Keychain
- Studio session lifecycle: idle → connecting → building → ready → live
- Preview frames come via IPC event broadcast from main to renderer

## What to do
1. Look at the screenshot I'm pasting — identify the exact error message
2. Based on the error, find the root cause in the relevant source file(s)
3. Apply the fix (patch the source files directly)
4. Run `npm run build` to confirm it still builds
5. Tell me what you changed and why

## Important rules
- Do NOT refactor or restructure code — only fix the bug
- Do NOT change any other functionality
- If the fix requires touching multiple files, list every file you changed
- Run `npm run build` at the end and confirm exit code 0
