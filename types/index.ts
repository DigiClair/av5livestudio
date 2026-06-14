/**
 * Shared TypeScript types for AV5LiveStudio.
 *
 * These are imported by main, preload, and renderer so the window.av5 bridge is
 * fully typed end to end. Domain types (Product, Script, etc. — Context/01 §5)
 * arrive in their own phases.
 */

/** The three cloud AI provider API keys. */
export type ApiKeyName = 'openagentic' | 'elevenlabs' | 'heygen'

/** All secrets stored in the Keychain (API keys + the optional OBS password). */
export type SecretName = ApiKeyName | 'obsPassword'

/** Whether a secret exists in the Keychain. Never the value itself. */
export type SecretStatus = 'set' | 'unset'

/** Status of every known secret. The renderer only ever sees this, not values. */
export type SecretStatusMap = Record<SecretName, SecretStatus>

/** UI/script languages supported in v1. */
export type AppLanguage = 'en' | 'ms'

/** Non-secret app settings, persisted as JSON under userData. */
export interface AppSettings {
  schemaVersion: number
  language: AppLanguage
  /** Placeholder for now; real voice picker arrives with the voice phase. */
  defaultVoice: string
  obs: {
    host: string
    port: number
  }
  createdAt: string
  updatedAt: string
}

/** A partial update to settings. OBS password is NOT here — it is a secret. */
export interface AppSettingsPatch {
  language?: AppLanguage
  defaultVoice?: string
  obs?: {
    host?: string
    port?: number
  }
}

/** Inputs for an OBS connection test. Password optional (passed from the form). */
export interface ObsTestParams {
  host: string
  port: number
  password?: string
}

/** Result of an OBS connection test. Reason is plain-language on failure. */
export type ObsTestResult =
  | { ok: true; obsVersion: string }
  | { ok: false; reason: string }

/**
 * The typed surface exposed to the renderer as window.av5. Every method maps to
 * one named ipcRenderer.invoke channel with a matching ipcMain.handle in main.
 */
export interface Av5Bridge {
  settings: {
    get(): Promise<AppSettings>
    set(patch: AppSettingsPatch): Promise<AppSettings>
  }
  keys: {
    status(): Promise<SecretStatusMap>
    set(name: SecretName, value: string): Promise<SecretStatusMap>
    clear(name: SecretName): Promise<SecretStatusMap>
  }
  obs: {
    test(params: ObsTestParams): Promise<ObsTestResult>
  }
}
