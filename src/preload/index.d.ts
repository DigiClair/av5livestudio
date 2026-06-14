/**
 * Ambient type for the preload bridge exposed on the renderer's window.
 *
 * The real shape lives in /types/index.ts (Av5Bridge) so main, preload, and
 * renderer all share one definition. This file just attaches it to window.
 */
import type { Av5Bridge } from '../../types'

declare global {
  interface Window {
    av5: Av5Bridge
  }
}

export {}
