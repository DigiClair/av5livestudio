import { contextBridge, ipcRenderer } from 'electron'
import type { IpcRendererEvent } from 'electron'
import type {
  AppSettings,
  AppSettingsPatch,
  Av5Bridge,
  AvatarGenerateAllResult,
  AvatarGenerateResult,
  AvatarProgressEvent,
  AvatarTestResult,
  AvatarVideoSource,
  ElevenLabsVoiceEntry,
  HeyGenAvatarEntry,
  LlmTestResult,
  ObsTestParams,
  ObsTestResult,
  Product,
  ProductInput,
  ProductSummary,
  Script,
  ScriptCostEstimate,
  ScriptGenerateParams,
  ScriptInput,
  ScriptSummary,
  SecretName,
  SecretStatusMap,
  StudioPreviewFrame,
  StudioSession,
  StudioStartParams,
  VoiceAudioSource,
  VoiceGenerateAllResult,
  VoiceGenerateResult,
  VoiceTestResult,
  WaveSpeedTestResult
} from '../../types'

/**
 * The typed bridge between the renderer (UI) and the main process.
 *
 * Each method is a thin wrapper over a named ipcRenderer.invoke channel with a
 * matching ipcMain.handle in src/main/ipc. The renderer must never touch Node,
 * fs, the Keychain, or any API SDK directly — everything flows through here.
 *
 * Security note: the key methods can only SET or CLEAR a secret and read its
 * STATUS. There is deliberately no method to read a secret value back.
 */
const av5: Av5Bridge = {
  settings: {
    get: (): Promise<AppSettings> => ipcRenderer.invoke('av5:settings:get'),
    set: (patch: AppSettingsPatch): Promise<AppSettings> =>
      ipcRenderer.invoke('av5:settings:set', patch)
  },
  keys: {
    status: (): Promise<SecretStatusMap> => ipcRenderer.invoke('av5:keys:status'),
    set: (name: SecretName, value: string): Promise<SecretStatusMap> =>
      ipcRenderer.invoke('av5:keys:set', name, value),
    clear: (name: SecretName): Promise<SecretStatusMap> =>
      ipcRenderer.invoke('av5:keys:clear', name)
  },
  obs: {
    test: (params: ObsTestParams): Promise<ObsTestResult> =>
      ipcRenderer.invoke('av5:obs:test', params)
  },
  wavespeed: {
    test: (): Promise<WaveSpeedTestResult> => ipcRenderer.invoke('av5:wavespeed:test')
  },
  products: {
    list: (): Promise<ProductSummary[]> => ipcRenderer.invoke('av5:products:list'),
    get: (id: string): Promise<Product | null> =>
      ipcRenderer.invoke('av5:products:get', id),
    save: (product: ProductInput): Promise<Product> =>
      ipcRenderer.invoke('av5:products:save', product),
    delete: (id: string): Promise<void> => ipcRenderer.invoke('av5:products:delete', id)
  },
  scripts: {
    list: (): Promise<ScriptSummary[]> => ipcRenderer.invoke('av5:scripts:list'),
    get: (id: string): Promise<Script | null> =>
      ipcRenderer.invoke('av5:scripts:get', id),
    save: (input: ScriptInput): Promise<Script> =>
      ipcRenderer.invoke('av5:scripts:save', input),
    delete: (id: string): Promise<void> => ipcRenderer.invoke('av5:scripts:delete', id),
    generate: (params: ScriptGenerateParams): Promise<Script> =>
      ipcRenderer.invoke('av5:scripts:generate', params)
  },
  llm: {
    test: (): Promise<LlmTestResult> => ipcRenderer.invoke('av5:llm:test')
  },
  voice: {
    test: (): Promise<VoiceTestResult> => ipcRenderer.invoke('av5:voice:test'),
    listVoices: (): Promise<{
      ok: boolean
      voices: ElevenLabsVoiceEntry[]
      reason?: string
    }> => ipcRenderer.invoke('av5:voice:listVoices'),
    generate: (scriptId: string, sectionId: string): Promise<VoiceGenerateResult> =>
      ipcRenderer.invoke('av5:voice:generate', { scriptId, sectionId }),
    generateAll: (scriptId: string): Promise<VoiceGenerateAllResult> =>
      ipcRenderer.invoke('av5:voice:generateAll', { scriptId }),
    audioPath: (scriptId: string, sectionId: string): Promise<VoiceAudioSource> =>
      ipcRenderer.invoke('av5:voice:audioPath', { scriptId, sectionId }),
    clear: (scriptId: string, sectionId: string): Promise<VoiceGenerateResult> =>
      ipcRenderer.invoke('av5:voice:clear', { scriptId, sectionId })
  },
  avatar: {
    test: (): Promise<AvatarTestResult> => ipcRenderer.invoke('av5:avatar:test'),
    listAvatars: (): Promise<{
      ok: boolean
      avatars: HeyGenAvatarEntry[]
      reason?: string
    }> => ipcRenderer.invoke('av5:avatar:listAvatars'),
    estimate: (scriptId: string, sectionId?: string): Promise<ScriptCostEstimate> =>
      ipcRenderer.invoke('av5:avatar:estimate', { scriptId, sectionId }),
    generate: (scriptId: string, sectionId: string): Promise<AvatarGenerateResult> =>
      ipcRenderer.invoke('av5:avatar:generate', { scriptId, sectionId }),
    generateAll: (scriptId: string): Promise<AvatarGenerateAllResult> =>
      ipcRenderer.invoke('av5:avatar:generateAll', { scriptId }),
    videoPath: (scriptId: string, sectionId: string): Promise<AvatarVideoSource> =>
      ipcRenderer.invoke('av5:avatar:videoPath', { scriptId, sectionId }),
    clear: (scriptId: string, sectionId: string): Promise<AvatarGenerateResult> =>
      ipcRenderer.invoke('av5:avatar:clear', { scriptId, sectionId }),
    onProgress: (callback: (event: AvatarProgressEvent) => void): (() => void) => {
      const handler = (_e: IpcRendererEvent, event: AvatarProgressEvent): void => {
        try {
          callback(event)
        } catch {
          /* swallow renderer-side listener errors */
        }
      }
      ipcRenderer.on('av5:avatar:progress', handler)
      return () => {
        ipcRenderer.removeListener('av5:avatar:progress', handler)
      }
    }
  },
  studio: {
    start: (params: StudioStartParams): Promise<StudioSession> =>
      ipcRenderer.invoke('av5:studio:start', params),
    stop: (): Promise<void> => ipcRenderer.invoke('av5:studio:stop'),
    goLive: (): Promise<{ ok: boolean; error?: string }> =>
      ipcRenderer.invoke('av5:studio:goLive'),
    stopLive: (): Promise<void> => ipcRenderer.invoke('av5:studio:stopLive'),
    switchSection: (sectionId: string): Promise<void> =>
      ipcRenderer.invoke('av5:studio:switchSection', sectionId),
    getState: (): Promise<StudioSession | null> =>
      ipcRenderer.invoke('av5:studio:getState'),
    onPreviewFrame: (
      callback: (frame: StudioPreviewFrame) => void
    ): (() => void) => {
      const handler = (_e: IpcRendererEvent, frame: StudioPreviewFrame): void => {
        try {
          callback(frame)
        } catch {
          /* swallow renderer-side listener errors */
        }
      }
      ipcRenderer.on('av5:studio:previewFrame', handler)
      return () => {
        ipcRenderer.removeListener('av5:studio:previewFrame', handler)
      }
    },
    onStateChange: (
      callback: (session: StudioSession | null) => void
    ): (() => void) => {
      const handler = (_e: IpcRendererEvent, session: StudioSession | null): void => {
        try {
          callback(session)
        } catch {
          /* swallow renderer-side listener errors */
        }
      }
      ipcRenderer.on('av5:studio:stateChange', handler)
      return () => {
        ipcRenderer.removeListener('av5:studio:stateChange', handler)
      }
    }
  }
}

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
