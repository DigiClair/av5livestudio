import { friendlyObsReason, obsConnection } from '../obs/connection'
import { buildScene, teardownScene, switchSection as switchSceneInObs } from '../obs/sceneBuilder'
import { startPreviewPolling, stopPreviewPolling } from '../obs/preview'
import type { PreviewFrameInternal } from '../obs/preview'
import { getScript } from '../storage/scripts'
import type { StudioSession, StudioState, StudioPreviewFrame } from '../../../types'

/**
 * Studio service — Phase 1.6 orchestrator.
 *
 * Ties together the OBS connection, scene builder, and preview poller into
 * a single session lifecycle:
 *
 *   idle -> connecting -> building -> ready -> live -> ready -> idle
 *
 * All public functions return promises; the IPC layer wraps them for the
 * renderer. State-change broadcasts are handled by the registered listeners.
 */

let currentSession: StudioSession | null = null
const stateListeners: Array<(session: StudioSession | null) => void> = []
const frameListeners: Array<(frame: StudioPreviewFrame) => void> = []

function setState(state: StudioState, error?: string): void {
  if (!currentSession) return
  currentSession = { ...currentSession, state, error }
  emitStateChange()
}

function emitStateChange(): void {
  for (const listener of stateListeners) {
    try {
      listener(currentSession)
    } catch {
      // Listener errors don't affect the session.
    }
  }
}

function emitFrame(frame: StudioPreviewFrame): void {
  for (const listener of frameListeners) {
    try {
      listener(frame)
    } catch {
      // Listener errors don't affect the session.
    }
  }
}

function handleObsFrame(internal: PreviewFrameInternal): void {
  emitFrame({
    imageData: internal.imageData,
    width: internal.width,
    height: internal.height
  })
}

export function onStateChange(
  callback: (session: StudioSession | null) => void
): () => void {
  stateListeners.push(callback)
  return () => {
    const idx = stateListeners.indexOf(callback)
    if (idx >= 0) stateListeners.splice(idx, 1)
  }
}

export function onPreviewFrame(
  callback: (frame: StudioPreviewFrame) => void
): () => void {
  frameListeners.push(callback)
  return () => {
    const idx = frameListeners.indexOf(callback)
    if (idx >= 0) frameListeners.splice(idx, 1)
  }
}

export function getState(): StudioSession | null {
  return currentSession
}

export async function startSession(
  scriptId: string,
  sectionId: string
): Promise<StudioSession> {
  if (currentSession && currentSession.state !== 'idle' && currentSession.state !== 'error') {
    throw new Error('A studio session is already active.')
  }

  const script = await getScript(scriptId)
  if (!script) throw new Error('Script not found.')
  if (script.status !== 'avatar_ready' && script.status !== 'live_ready') {
    throw new Error('Script avatar videos are not ready yet. Complete the Avatar step first.')
  }

  const section = script.sections.find((s) => s.id === sectionId)
  if (!section) throw new Error('Section not found.')
  if (section.avatar.status !== 'ready') {
    throw new Error('This section does not have a ready avatar video.')
  }

  currentSession = {
    scriptId,
    sectionId,
    sceneName: '',
    state: 'connecting',
    sourceCount: 0
  }
  emitStateChange()

  try {
    await obsConnection.connect()
  } catch (error) {
    setState('error', friendlyObsReason(error))
    return currentSession!
  }

  setState('building')

  const result = await buildScene({ scriptId, sectionId })
  if (!result.ok) {
    setState('error', result.error ?? 'Scene build failed.')
    return currentSession!
  }

  currentSession = {
    ...currentSession!,
    sceneName: result.sceneName,
    sourceCount: result.sourceCount,
    state: 'ready'
  }
  emitStateChange()

  await startPreviewPolling(handleObsFrame)

  return currentSession!
}

export async function stopSession(): Promise<void> {
  await stopPreviewPolling()
  if (obsConnection.isConnected()) {
    try {
      await obsConnection.getObs().call('StopStream')
    } catch {
      // Stream may not be running.
    }
  }
  if (currentSession?.sceneName) {
    await teardownScene(currentSession.sceneName)
  }
  if (obsConnection.isConnected()) {
    await obsConnection.disconnect()
  }
  currentSession = null
  emitStateChange()
}

export async function goLive(): Promise<{ ok: boolean; error?: string }> {
  if (!currentSession) throw new Error('No active session.')
  if (currentSession.state !== 'ready') {
    return { ok: false, error: 'Session is not in ready state.' }
  }
  try {
    const obs = obsConnection.getObs()
    // Use StartStreaming for live commerce (streams to TikTok/Shopee/YouTube)
    // VirtualCam is video-only and doesn't carry audio
    await obs.call('StartStream')
    setState('live')

    // Auto-advance through sections
    void autoAdvanceSections()

    return { ok: true }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    return { ok: false, error: `Could not start streaming: ${msg}` }
  }
}

async function autoAdvanceSections(): Promise<void> {
  if (!currentSession) return
  const script = await getScript(currentSession.scriptId)
  if (!script) return

  const readySections = script.sections.filter((s) => s.avatar.status === 'ready')
  const currentIndex = readySections.findIndex((s) => s.id === currentSession?.sectionId)

  if (currentIndex < 0 || currentIndex >= readySections.length - 1) {
    // Already on last section or section not found
    return
  }

  // Wait for current section's video duration, then advance
  // For now, use a simple delay based on estimated section duration
  // In the future, we could query OBS for the actual video duration
  const estimatedDurationMs = 15000 // 15 seconds per section (adjust as needed)

  for (let i = currentIndex + 1; i < readySections.length; i++) {
    await new Promise((resolve) => setTimeout(resolve, estimatedDurationMs))

    if (!currentSession || currentSession.state !== 'live') {
      break // Session ended or stopped
    }

    try {
      await switchSection(readySections[i].id)
    } catch (error) {
      console.error('[studio] Failed to auto-advance to section:', error)
      break
    }
  }
}

export async function stopLive(): Promise<void> {
  if (!currentSession) throw new Error('No active session.')
  if (!obsConnection.isConnected()) return
  try {
    await obsConnection.getObs().call('StopStream')
  } catch {
    // Already stopped.
  }
  setState('ready')
}

export async function switchSection(sectionId: string): Promise<void> {
  if (!currentSession) throw new Error('No active session.')
  await switchSceneInObs(currentSession.sceneName, currentSession.scriptId, sectionId)
  currentSession = { ...currentSession, sectionId }
  emitStateChange()
}
