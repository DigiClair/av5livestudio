import { contextBridge } from 'electron'

/**
 * The typed bridge between the renderer (UI) and the main process.
 *
 * Phase 1.0: intentionally EMPTY. No privileged methods exist yet. Future
 * phases (settings/keychain, storage, OBS, AI) add named, typed methods here,
 * each backed by a main-process IPC handler. The renderer must never touch
 * Node, fs, the Keychain, or any API SDK directly — everything flows through
 * this bridge.
 */
const av5 = {} as const

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('av5', av5)
  } catch (error) {
    // If exposure fails, surface it in the main/devtools log rather than
    // silently leaving the bridge undefined.
    console.error('Failed to expose the av5 bridge:', error)
  }
} else {
  // contextIsolation must be on (see Context/04 §3). This branch should never
  // run; it exists to make a misconfiguration obvious during development.
  console.error('contextIsolation is disabled — refusing to attach av5 unsafely.')
}
