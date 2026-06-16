import { obsConnection } from './connection'

/**
 * Preview polling (Phase 1.6).
 *
 * Polls OBS's GetSourceScreenshot at ~5 FPS (200ms) to deliver base64 PNG
 * frames to the renderer. The renderer displays them as <img> elements.
 *
 * We use GetSourceScreenshot on the current program scene instead of
 * GetPreviewImage because the latter is a Studio Mode concept that may not
 * be enabled. GetSourceScreenshot always works.
 *
 * We request a downscaled width (540px) to keep the base64 payload manageable.
 */

const DEFAULT_INTERVAL_MS = 200
const PREVIEW_WIDTH = 540

export interface PreviewFrameInternal {
  imageData: string
  width: number
  height: number
}

type FrameCallback = (frame: PreviewFrameInternal) => void

let pollTimer: ReturnType<typeof setInterval> | null = null
let frameCallback: FrameCallback | null = null
let polling = false

export async function startPreviewPolling(
  callback: FrameCallback,
  intervalMs: number = DEFAULT_INTERVAL_MS
): Promise<void> {
  await stopPreviewPolling()
  frameCallback = callback
  polling = true

  pollTimer = setInterval(() => {
    if (!polling) return
    if (!obsConnection.isConnected()) return
    pollFrame()
  }, intervalMs)
}

export async function stopPreviewPolling(): Promise<void> {
  polling = false
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  frameCallback = null
}

async function pollFrame(): Promise<void> {
  if (!obsConnection.isConnected() || !frameCallback) return
  const obs = obsConnection.getObs()

  try {
    const scenes = await obs.call('GetCurrentProgramScene')
    if (!scenes?.sceneName) return

    const screenshot = await obs.call('GetSourceScreenshot', {
      sourceName: scenes.sceneName,
      imageFormat: 'png',
      imageWidth: PREVIEW_WIDTH
    })

    if (screenshot?.imageData && frameCallback) {
      frameCallback({
        imageData: screenshot.imageData,
        width: PREVIEW_WIDTH,
        height: 0
      })
    }
  } catch {
    // Transient error on one frame — skip rather than stop polling.
  }
}
