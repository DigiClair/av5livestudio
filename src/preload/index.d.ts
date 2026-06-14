/**
 * Ambient type for the preload bridge exposed on the renderer's window.
 *
 * Phase 1.0: the bridge is empty. As methods are added in src/preload/index.ts,
 * mirror their signatures here so the renderer gets full type-checking on
 * window.av5.*.
 */
export interface Av5Bridge {}

declare global {
  interface Window {
    av5: Av5Bridge
  }
}

export {}
