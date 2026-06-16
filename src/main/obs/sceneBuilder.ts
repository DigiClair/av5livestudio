import { obsConnection } from './connection'
import { getScript } from '../storage/scripts'
import { getProduct } from '../storage/products'
import type { Script, ScriptSection } from '../../../types'

/**
 * OBS scene builder (Phase 1.6).
 *
 * Builds a 9:16 OBS scene with:
 *   1. Background color source (fills canvas)
 *   2. Avatar video source (ffmpeg_source playing the section's MP4)
 *   3. Product card text overlay (text_ft2_source_v2 on macOS)
 *
 * Source names are unique per scene so we can address them for switching
 * sections and teardown. The scene name itself is unique per session:
 *   av5-studio-{scriptId}-{timestamp}
 */

interface SceneBuildParams {
  scriptId: string
  sectionId: string
  canvasWidth?: number
  canvasHeight?: number
}

interface SceneBuildResult {
  ok: boolean
  sceneName: string
  sourceCount: number
  error?: string
}

const BACKGROUND_NAME = 'av5-background'
const AVATAR_NAME = 'av5-avatar-video'
const OVERLAY_NAME = 'av5-product-card'

function buildSceneName(scriptId: string): string {
  const ts = Date.now()
  return `av5-studio-${scriptId}-${ts}`
}

async function resolveCanvasSize(): Promise<{ w: number; h: number }> {
  const obs = obsConnection.getObs()
  try {
    const video = await obs.call('GetVideoSettings')
    return {
      w: typeof video.baseWidth === 'number' ? video.baseWidth : 1080,
      h: typeof video.baseHeight === 'number' ? video.baseHeight : 1920
    }
  } catch {
    return { w: 1080, h: 1920 }
  }
}

function formatPrice(price: string | undefined): string {
  if (!price) return ''
  return `RM ${price}`
}

async function removeIfExists(obs: ReturnType<typeof obsConnection.getObs>, name: string): Promise<void> {
  try {
    await obs.call('RemoveScene', { sceneName: name })
  } catch {
    // Not there — fine.
  }
}

export async function buildScene(params: SceneBuildParams): Promise<SceneBuildResult> {
  const obs = obsConnection.getObs()
  const sceneName = buildSceneName(params.scriptId)

  const script: Script | null = await getScript(params.scriptId)
  if (!script) {
    return { ok: false, sceneName, sourceCount: 0, error: 'Script not found.' }
  }

  const section: ScriptSection | undefined = script.sections.find(
    (s) => s.id === params.sectionId
  )
  if (!section) {
    return { ok: false, sceneName, sourceCount: 0, error: 'Section not found.' }
  }
  if (section.avatar.status !== 'ready' || !section.avatar.path) {
    return { ok: false, sceneName, sourceCount: 0, error: 'Section avatar video is not ready.' }
  }

  const product = script.productId ? await getProduct(script.productId) : null
  const { w: canvasW, h: canvasH } = await resolveCanvasSize()

  // Remove any stale scene with the same name (shouldn't exist but be safe).
  await removeIfExists(obs, sceneName)

  try {
    await obs.call('CreateScene', { sceneName })
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    return { ok: false, sceneName, sourceCount: 0, error: `Could not create scene: ${msg}` }
  }

  let sourceCount = 0

  // 1. Background
  try {
    const bgResult = await obs.call('CreateInput', {
      sceneName,
      inputName: BACKGROUND_NAME,
      inputKind: 'color_source_v3',
      inputSettings: {
        color: 0xff08090a
      }
    })
    await obs.call('SetSceneItemTransform', {
      sceneName,
      sceneItemId: bgResult.sceneItemId,
      sceneItemTransform: {
        positionX: 0,
        positionY: 0,
        scaleX: canvasW,
        scaleY: canvasH
      }
    })
    sourceCount += 1
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    console.error('[sceneBuilder] background error:', msg)
  }

  // 2. Avatar video
  try {
    const avatarResult = await obs.call('CreateInput', {
      sceneName,
      inputName: AVATAR_NAME,
      inputKind: 'ffmpeg_source',
      inputSettings: {
        local_file: section.avatar.path,
        is_local_file: true,
        looping: true,
        close_when_inactive: false,
        restart_on_activate: true
      }
    })
    // Avatar occupies most of the frame, leaving ~20% at bottom for product card.
    const avatarH = Math.round(canvasH * 0.8)
    const avatarScaleY = avatarH / canvasH
    await obs.call('SetSceneItemTransform', {
      sceneName,
      sceneItemId: avatarResult.sceneItemId,
      sceneItemTransform: {
        positionX: 0,
        positionY: 0,
        scaleX: 1,
        scaleY: avatarScaleY
      }
    })

    // Ensure audio is enabled and not muted.
    // OBS uses inputVolumeDb (decibels, 0 = full volume) or inputVolumeMul (multiplier, 1.0 = full).
    try {
      await obs.call('SetInputVolume', {
        inputName: AVATAR_NAME,
        inputVolumeDb: 0,
        inputVolumeMul: 1.0
      })
    } catch (volErr) {
      console.warn('[sceneBuilder] SetInputVolume failed (non-fatal):', volErr)
    }

    // Make sure the source is not muted.
    try {
      await obs.call('SetInputMute', {
        inputName: AVATAR_NAME,
        inputMuted: false
      })
    } catch (muteErr) {
      console.warn('[sceneBuilder] SetInputMute failed (non-fatal):', muteErr)
    }

    // Set audio monitor type: 1 = "Monitor and Output" (so audio plays through OBS and virtual cam).
    try {
      await obs.call('SetInputAudioMonitorType', {
        inputName: AVATAR_NAME,
        monitorType: 'OBS_MONITORING_TYPE_MONITOR_AND_OUTPUT'
      })
    } catch (monErr) {
      console.warn('[sceneBuilder] SetInputAudioMonitorType failed (non-fatal):', monErr)
    }

    sourceCount += 1
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    console.error('[sceneBuilder] avatar video error:', msg)
  }
  // 3. Product card text overlay (macOS uses FreeType2)
  const productLabel = product
    ? [product.name, formatPrice(product.promoPrice ?? product.price)].filter(Boolean).join('\n')
    : script.name

  try {
    const textResult = await obs.call('CreateInput', {
      sceneName,
      inputName: OVERLAY_NAME,
      inputKind: 'text_ft2_source_v2',
      inputSettings: {
        text: productLabel,
        color1: 0xff191a1b,
        font: {
          face: 'Inter',
          size: Math.round(canvasH * 0.028)
        }
      }
    })
    const textH = Math.round(canvasH * 0.2)
    await obs.call('SetSceneItemTransform', {
      sceneName,
      sceneItemId: textResult.sceneItemId,
      sceneItemTransform: {
        positionX: 0,
        positionY: canvasH - textH,
        scaleX: 1,
        scaleY: 1
      }
    })
    sourceCount += 1
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    console.error('[sceneBuilder] product card text error:', msg)
  }

  // Activate the scene
  try {
    await obs.call('SetCurrentProgramScene', { sceneName })
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    console.error('[sceneBuilder] SetCurrentProgramScene error:', msg)
  }

  return { ok: sourceCount > 0, sceneName, sourceCount }
}

export async function switchSection(
  sceneName: string,
  scriptId: string,
  sectionId: string
): Promise<void> {
  const obs = obsConnection.getObs()
  const script = await getScript(scriptId)
  if (!script) throw new Error('Script not found.')

  const section = script.sections.find((s) => s.id === sectionId)
  if (!section) throw new Error('Section not found.')
  if (section.avatar.status !== 'ready' || !section.avatar.path) {
    throw new Error('Section avatar video is not ready.')
  }

  // Update the ffmpeg_source input settings to point to the new file.
  try {
    await obs.call('SetInputSettings', {
      inputName: AVATAR_NAME,
      inputSettings: {
        local_file: section.avatar.path,
        is_local_file: true,
        looping: true,
        close_when_inactive: false,
        restart_on_activate: true
      }
    })
    // Restart playback by toggling visibility (disable then re-enable).
    const items = await obs.call('GetSceneItemList', { sceneName })
    const avatarItem = items.sceneItems.find(
      (i) => i.sourceName === AVATAR_NAME
    )
    if (avatarItem) {
      await obs.call('SetSceneItemEnabled', {
        sceneName,
        sceneItemId: avatarItem.sceneItemId as number,
        sceneItemEnabled: false
      })
      await obs.call('SetSceneItemEnabled', {
        sceneName,
        sceneItemId: avatarItem.sceneItemId as number,
        sceneItemEnabled: true
      })
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    throw new Error(`Could not switch section: ${msg}`)
  }
}

export async function teardownScene(sceneName: string): Promise<void> {
  if (!obsConnection.isConnected()) return
  const obs = obsConnection.getObs()
  try {
    await obs.call('RemoveScene', { sceneName })
  } catch {
    // Already removed or never created.
  }
}
