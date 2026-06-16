import { BrowserWindow, ipcMain } from 'electron'
import type {
  AppSettingsPatch,
  ObsTestParams,
  ProductInput,
  ScriptGenerateParams,
  ScriptInput,
  SecretName
} from '../../../types'
import { getAllStatuses, setSecret, deleteSecret } from '../keychain'
import { getSettings, updateSettings } from '../storage'
import { testConnection } from '../obs/controller'
import { testConnection as testWaveSpeed } from '../wavespeed/controller'
import {
  listProducts,
  getProduct,
  saveProduct,
  deleteProduct
} from '../storage/products'
import {
  listScripts,
  getScript,
  saveScript,
  deleteScript
} from '../storage/scripts'
import { generateScript } from '../ai/generate'
import { testLlm, LlmError } from '../ai/llm'
import {
  generateForSection,
  generateForAll,
  clearForSection,
  resolveAudioSource,
  testCurrentProvider,
  listProviderVoices
} from '../voice/service'
import {
  clearAvatarForSection,
  estimateForScript,
  generateAvatarForAll,
  generateAvatarForSection,
  listAvatars,
  onAvatarProgress,
  resolveVideoSource,
  testAvatarProvider
} from '../avatar/service'
import {
  startSession,
  stopSession,
  goLive,
  stopLive,
  switchSection as switchStudioSection,
  getState,
  onStateChange,
  onPreviewFrame
} from '../studio/service'
import type { StudioStartParams } from '../../../types'

/**
 * IPC registration (Context/04 §3 + §4).
 *
 * Each channel below has a matching method on window.av5 (see src/preload).
 * Rules enforced here:
 *   - All renderer input is treated as untrusted and validated/coerced.
 *   - Secret VALUES never travel back to the renderer — key channels return
 *     only the status map (set/unset).
 *   - Errors are turned into friendly Error messages; raw internals stay in
 *     the main-process log.
 *
 * Channel list:
 *   av5:settings:get    -> AppSettings
 *   av5:settings:set    (patch) -> AppSettings
 *   av5:keys:status     -> SecretStatusMap
 *   av5:keys:set        (name, value) -> SecretStatusMap
 *   av5:keys:clear      (name) -> SecretStatusMap
 *   av5:obs:test        (params) -> ObsTestResult
 *   av5:wavespeed:test  -> WaveSpeedTestResult
 *   av5:products:list   -> ProductSummary[]
 *   av5:products:get    (id) -> Product | null
 *   av5:products:save   (input) -> Product
 *   av5:products:delete (id) -> void
 *   av5:scripts:list    -> ScriptSummary[]
 *   av5:scripts:get     (id) -> Script | null
 *   av5:scripts:save    (input) -> Script
 *   av5:scripts:delete  (id) -> void
 *   av5:scripts:generate (params) -> Script
 *   av5:llm:test        -> LlmTestResult
 *   av5:voice:test      -> VoiceTestResult (provider-aware)
 *   av5:voice:listVoices -> { ok, voices, reason? } (ElevenLabs)
 *   av5:voice:generate  (scriptId, sectionId) -> VoiceGenerateResult
 *   av5:voice:generateAll (scriptId) -> VoiceGenerateAllResult
 *   av5:voice:audioPath (scriptId, sectionId) -> VoiceAudioSource
 *   av5:voice:clear     (scriptId, sectionId) -> VoiceGenerateResult
 *   av5:avatar:test     -> AvatarTestResult
 *   av5:avatar:listAvatars -> { ok, avatars, reason? }
 *   av5:avatar:estimate (scriptId, sectionId?) -> ScriptCostEstimate
 *   av5:avatar:generate (scriptId, sectionId) -> AvatarGenerateResult
 *   av5:avatar:generateAll (scriptId) -> AvatarGenerateAllResult
 *   av5:avatar:videoPath (scriptId, sectionId) -> AvatarVideoSource
 *   av5:avatar:clear    (scriptId, sectionId) -> AvatarGenerateResult
 *   EVENT av5:avatar:progress { scriptId, sectionId, phase, elapsedSeconds }
 */

const VALID_SECRETS: readonly SecretName[] = [
  'openagentic',
  'elevenlabs',
  'heygen',
  'wavespeed',
  'obsPassword'
]

function assertSecretName(name: unknown): asserts name is SecretName {
  if (typeof name !== 'string' || !VALID_SECRETS.includes(name as SecretName)) {
    throw new Error('Unknown secret name')
  }
}

export function registerIpcHandlers(): void {
  // --- Settings ---------------------------------------------------------
  ipcMain.handle('av5:settings:get', async () => {
    return getSettings()
  })

  ipcMain.handle('av5:settings:set', async (_event, patch: AppSettingsPatch) => {
    return updateSettings(patch ?? {})
  })

  // --- Secret keys (status in/out only; values never returned) ----------
  ipcMain.handle('av5:keys:status', async () => {
    return getAllStatuses()
  })

  ipcMain.handle('av5:keys:set', async (_event, name: unknown, value: unknown) => {
    assertSecretName(name)
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new Error('Please enter a value before saving.')
    }
    await setSecret(name, value.trim())
    return getAllStatuses()
  })

  ipcMain.handle('av5:keys:clear', async (_event, name: unknown) => {
    assertSecretName(name)
    await deleteSecret(name)
    return getAllStatuses()
  })

  // --- OBS ---------------------------------------------------------------
  ipcMain.handle('av5:obs:test', async (_event, params: ObsTestParams) => {
    return testConnection(params)
  })

  // --- WaveSpeed (read-only key check; never submits a generation) -------
  ipcMain.handle('av5:wavespeed:test', async () => {
    return testWaveSpeed()
  })

  // --- Products (skincare library; plain JSON, no secrets) ---------------
  ipcMain.handle('av5:products:list', async () => {
    return listProducts()
  })

  ipcMain.handle('av5:products:get', async (_event, id: unknown) => {
    if (typeof id !== 'string') throw new Error('Invalid product id.')
    return getProduct(id)
  })

  ipcMain.handle('av5:products:save', async (_event, input: ProductInput) => {
    return saveProduct(input ?? {})
  })

  ipcMain.handle('av5:products:delete', async (_event, id: unknown) => {
    if (typeof id !== 'string') throw new Error('Invalid product id.')
    await deleteProduct(id)
  })

  // --- Scripts (live-selling scripts; plain JSON, no secrets) ------------
  ipcMain.handle('av5:scripts:list', async () => {
    return listScripts()
  })

  ipcMain.handle('av5:scripts:get', async (_event, id: unknown) => {
    if (typeof id !== 'string') throw new Error('Invalid script id.')
    return getScript(id)
  })

  ipcMain.handle('av5:scripts:save', async (_event, input: ScriptInput) => {
    return saveScript(input ?? {})
  })

  ipcMain.handle('av5:scripts:delete', async (_event, id: unknown) => {
    if (typeof id !== 'string') throw new Error('Invalid script id.')
    await deleteScript(id)
  })

  // --- Script generation (OpenAgentic; key read in main only) ------------
  ipcMain.handle('av5:scripts:generate', async (_event, params: ScriptGenerateParams) => {
    try {
      return await generateScript(params)
    } catch (error) {
      // Surface friendly LLM messages; wrap anything else generically.
      if (error instanceof LlmError) throw new Error(error.message)
      throw new Error('Could not generate the script. Please try again.')
    }
  })

  // --- LLM connectivity check --------------------------------------------
  ipcMain.handle('av5:llm:test', async () => {
    return testLlm()
  })

  // --- Voice (ElevenLabs / WaveSpeed — Phase 1.4A) -----------------------
  ipcMain.handle('av5:voice:test', async () => {
    return testCurrentProvider()
  })

  ipcMain.handle('av5:voice:listVoices', async () => {
    return listProviderVoices()
  })

  ipcMain.handle('av5:voice:generate', async (_event, args: unknown) => {
    const { scriptId, sectionId } = readVoiceArgs(args, true)
    return generateForSection({ scriptId, sectionId: sectionId as string })
  })

  ipcMain.handle('av5:voice:generateAll', async (_event, args: unknown) => {
    const { scriptId } = readVoiceArgs(args, false)
    return generateForAll({ scriptId })
  })

  ipcMain.handle('av5:voice:audioPath', async (_event, args: unknown) => {
    const { scriptId, sectionId } = readVoiceArgs(args, true)
    return resolveAudioSource({ scriptId, sectionId: sectionId as string })
  })

  ipcMain.handle('av5:voice:clear', async (_event, args: unknown) => {
    const { scriptId, sectionId } = readVoiceArgs(args, true)
    return clearForSection({ scriptId, sectionId: sectionId as string })
  })

  // --- Avatar (HeyGen — Phase 1.5) --------------------------------------
  ipcMain.handle('av5:avatar:test', async () => {
    return testAvatarProvider()
  })

  ipcMain.handle('av5:avatar:listAvatars', async () => {
    return listAvatars()
  })

  ipcMain.handle('av5:avatar:estimate', async (_event, args: unknown) => {
    const o = (args && typeof args === 'object' ? args : {}) as Record<string, unknown>
    const scriptId = typeof o.scriptId === 'string' ? o.scriptId.trim() : ''
    if (!scriptId) throw new Error('Invalid script id.')
    const sectionId =
      typeof o.sectionId === 'string' && o.sectionId.trim().length > 0
        ? o.sectionId.trim()
        : undefined
    return estimateForScript({ scriptId, sectionId })
  })

  ipcMain.handle('av5:avatar:generate', async (_event, args: unknown) => {
    const { scriptId, sectionId } = readVoiceArgs(args, true)
    return generateAvatarForSection({ scriptId, sectionId: sectionId as string })
  })

  ipcMain.handle('av5:avatar:generateAll', async (_event, args: unknown) => {
    const { scriptId } = readVoiceArgs(args, false)
    return generateAvatarForAll({ scriptId })
  })

  ipcMain.handle('av5:avatar:videoPath', async (_event, args: unknown) => {
    const { scriptId, sectionId } = readVoiceArgs(args, true)
    return resolveVideoSource({ scriptId, sectionId: sectionId as string })
  })

  ipcMain.handle('av5:avatar:clear', async (_event, args: unknown) => {
    const { scriptId, sectionId } = readVoiceArgs(args, true)
    return clearAvatarForSection({ scriptId, sectionId: sectionId as string })
  })

  // Mid-render progress events. We broadcast to every open BrowserWindow on
  // the 'av5:avatar:progress' channel; the preload bridge exposes
  // window.av5.avatar.onProgress() for the renderer to subscribe.
  onAvatarProgress((event) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send('av5:avatar:progress', event)
      }
    }
  })

  // --- Studio (Phase 1.6 — OBS scene + preview) ----------------------
  ipcMain.handle('av5:studio:start', async (_event, params: StudioStartParams) => {
    if (typeof params.scriptId !== 'string' || !params.scriptId.trim()) {
      throw new Error('Invalid script id.')
    }
    if (typeof params.sectionId !== 'string' || !params.sectionId.trim()) {
      throw new Error('Invalid section id.')
    }
    return startSession(params.scriptId.trim(), params.sectionId.trim())
  })

  ipcMain.handle('av5:studio:stop', async () => {
    return stopSession()
  })

  ipcMain.handle('av5:studio:goLive', async () => {
    return goLive()
  })

  ipcMain.handle('av5:studio:stopLive', async () => {
    return stopLive()
  })

  ipcMain.handle('av5:studio:switchSection', async (_event, sectionId: unknown) => {
    if (typeof sectionId !== 'string' || !sectionId.trim()) {
      throw new Error('Invalid section id.')
    }
    return switchStudioSection(sectionId.trim())
  })

  ipcMain.handle('av5:studio:getState', async () => {
    return getState()
  })

  // Broadcast studio state changes to all windows.
  onStateChange((session) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send('av5:studio:stateChange', session)
      }
    }
  })

  // Broadcast preview frames to all windows.
  onPreviewFrame((frame) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send('av5:studio:previewFrame', frame)
      }
    }
  })
}

function readVoiceArgs(
  args: unknown,
  requireSection: boolean
): { scriptId: string; sectionId: string | null } {
  const o = (args && typeof args === 'object' ? args : {}) as Record<string, unknown>
  const scriptId = o.scriptId
  if (typeof scriptId !== 'string' || scriptId.trim().length === 0) {
    throw new Error('Invalid script id.')
  }
  const sectionRaw = o.sectionId
  if (requireSection) {
    if (typeof sectionRaw !== 'string' || sectionRaw.trim().length === 0) {
      throw new Error('Invalid section id.')
    }
    return { scriptId: scriptId.trim(), sectionId: sectionRaw.trim() }
  }
  return { scriptId: scriptId.trim(), sectionId: null }
}
