/**
 * Shared TypeScript types for AV5LiveStudio.
 *
 * These are imported by main, preload, and renderer so the window.av5 bridge is
 * fully typed end to end. Domain types (Product, Script, etc. — Context/01 §5)
 * arrive in their own phases.
 */

/** The cloud AI provider API keys. */
export type ApiKeyName = 'openagentic' | 'elevenlabs' | 'heygen' | 'wavespeed'

/** All secrets stored in the Keychain (API keys + the optional OBS password). */
export type SecretName = ApiKeyName | 'obsPassword'

/** Whether a secret exists in the Keychain. Never the value itself. */
export type SecretStatus = 'set' | 'unset'

/** Status of every known secret. The renderer only ever sees this, not values. */
export type SecretStatusMap = Record<SecretName, SecretStatus>

/** UI/script languages supported in v1. */
export type AppLanguage = 'en' | 'ms'

/* ------------------------------------------------------------------ */
/* Voice (Phase 1.4 / 1.4A)                                           */
/* ------------------------------------------------------------------ */

/** Active voice provider. ElevenLabs is default; WaveSpeed is alt. */
export type VoiceProvider = 'elevenlabs' | 'wavespeed'

/** Output audio format. ElevenLabs outputs MP3; WaveSpeed TBD. */
export type VoiceFormat = 'wav' | 'mp3'

/** A voice entry fetched from the ElevenLabs API. */
export interface ElevenLabsVoiceEntry {
  voiceId: string
  name: string
  /** Language tag from the API labels (e.g. 'en', 'ms', 'id'). */
  language?: string
}

/** Non-secret ElevenLabs settings. */
export interface ElevenLabsSettings {
  voiceId: string
  voiceName: string
  modelId: string
}

/** Non-secret WaveSpeed voice settings (TBD — stubbed in 1.4A). */
export interface WaveSpeedVoiceSettings {
  model: string
  voiceId: string
}

/** Voice section of AppSettings. */
export interface VoiceSettings {
  provider: VoiceProvider
  elevenlabs: ElevenLabsSettings
  wavespeed: WaveSpeedVoiceSettings
}

/** Non-secret app settings, persisted as JSON under userData. */
export interface AppSettings {
  schemaVersion: number
  language: AppLanguage
  /** Legacy free-text default-voice field; kept for back-compat. */
  defaultVoice: string
  obs: {
    host: string
    port: number
  }
  /**
   * OpenAgentic LLM connection (non-secret). The API key is NOT here — it lives
   * only in the Keychain. baseUrl/model are configurable so we can point at the
   * real OpenAgentic endpoint without code changes.
   */
  llm: {
    baseUrl: string
    model: string
  }
  /** Voice provider + per-provider TTS settings (Phase 1.4A). */
  voice: VoiceSettings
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
  llm?: {
    baseUrl?: string
    model?: string
  }
  voice?: {
    provider?: VoiceProvider
    elevenlabs?: Partial<ElevenLabsSettings>
    wavespeed?: Partial<WaveSpeedVoiceSettings>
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
 * Result of a WaveSpeed key test (Phase 1.1A — key + test only, no generation).
 *
 * Three visible outcomes drive the UI's green/amber/red:
 *   - { ok: true,  verified: true }   GREEN  — key authenticated for real.
 *   - { ok: true,  verified: false }  AMBER  — key saved, but not live-verified
 *                                              (e.g. account not topped up, rate
 *                                              limited, or no key present yet).
 *   - { ok: false }                   RED    — key is invalid/rejected (401-style)
 *                                              or the check could not run.
 * `note` is always a short, plain-language message safe to show the operator.
 */
export type WaveSpeedTestResult =
  | { ok: true; verified: true; note: string }
  | { ok: true; verified: false; note: string }
  | { ok: false; note: string }

/* ------------------------------------------------------------------ */
/* Product library (Phase 1.2 — Context/01 §5)                        */
/* ------------------------------------------------------------------ */

/** Product category. Skincare-first in v1; jewelry arrives in v3. */
export type ProductCategory = 'skincare'

/** Rough stock state shown on cards and used (later) by the script. */
export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock' | 'preorder'

/**
 * One Avenys product = structured knowledge the script generator will consume
 * in Phase 1.3. Stored as one JSON file per product under userData/products/.
 *
 * Only id, brand, name, category are required — Aliff can save a partial product
 * and fill in more later. The CLAIM SAFETY fields (claimAllowed / claimBlocked /
 * disclaimer) are brand/legal critical and surfaced distinctly in the UI.
 */
export interface Product {
  // Core
  id: string
  brand: string
  name: string
  category: ProductCategory
  shortName?: string
  price?: string
  promoPrice?: string
  stockStatus?: StockStatus

  // Selling
  sellingPoints: string[]
  proofPoints: string[]

  // Skincare-specific
  skinType?: string
  ingredientHighlights: string[]
  texture?: string
  howToUse?: string
  whoShouldUse?: string
  whoShouldAvoid?: string
  routineStep?: string

  // Claim safety (brand/legal critical — visually distinct in the UI)
  claimAllowed: string[]
  claimBlocked: string[]
  disclaimer?: string

  // Media (no upload pipeline this phase — plain paths/URLs)
  images: string[]
  videos: string[]

  // Meta
  schemaVersion: number
  createdAt: string
  updatedAt: string
}

/**
 * What the renderer sends to save a product. Server fills id (on create),
 * schemaVersion and timestamps; all other fields optional so partial saves work.
 */
export interface ProductInput {
  id?: string
  brand?: string
  name?: string
  category?: ProductCategory
  shortName?: string
  price?: string
  promoPrice?: string
  stockStatus?: StockStatus
  sellingPoints?: string[]
  proofPoints?: string[]
  skinType?: string
  ingredientHighlights?: string[]
  texture?: string
  howToUse?: string
  whoShouldUse?: string
  whoShouldAvoid?: string
  routineStep?: string
  claimAllowed?: string[]
  claimBlocked?: string[]
  disclaimer?: string
  images?: string[]
  videos?: string[]
}

/** Lightweight shape for the library list/grid (avoids loading every field). */
export interface ProductSummary {
  id: string
  brand: string
  name: string
  category: ProductCategory
  price?: string
  promoPrice?: string
  stockStatus?: StockStatus
  /** True if any claim-safety guidance is set (allowed or blocked claims). */
  hasClaimGuidance: boolean
  updatedAt: string
}

/* ------------------------------------------------------------------ */
/* Script generation (Phase 1.3 — Context/01 §5)                      */
/* ------------------------------------------------------------------ */

/** Live-selling script section types (Context/01 §5). */
export type SectionType =
  | 'welcome'
  | 'intro'
  | 'benefit'
  | 'proof'
  | 'objection'
  | 'faq'
  | 'offer'
  | 'cta'
  | 'transition'
  | 'closing'

/** Script lifecycle status; gates downstream phases (voice/avatar/live). */
export type ScriptStatus =
  | 'draft'
  | 'generated'
  | 'voice_ready'
  | 'avatar_ready'
  | 'live_ready'

/** Per-section voice manifest (Phase 1.4 — Context/01 §5). */
export type SectionVoiceStatus = 'none' | 'generating' | 'ready' | 'error'

export interface SectionVoice {
  status: SectionVoiceStatus
  provider: VoiceProvider
  voice: string
  model: string
  format: VoiceFormat
  /** Absolute path under userData/audio/<scriptId>/<sectionId>.<ext>. */
  path: string | null
  durationMs: number | null
  generatedAt: string | null
  error?: string | null
}

/** One spoken section of a script. */
export interface ScriptSection {
  id: string
  type: SectionType
  title: string
  spokenText: string
  visualCue?: string
  order: number
  voice: SectionVoice
}

/**
 * One live-selling script, generated from a product and then editable.
 * Stored as one JSON file per id under userData/scripts/.
 */
export interface Script {
  id: string
  name: string
  productId: string
  language: AppLanguage
  voiceId?: string
  speed?: number
  avatarId?: string
  status: ScriptStatus
  sections: ScriptSection[]
  schemaVersion: number
  createdAt: string
  updatedAt: string
}

/** What the renderer sends to save a script (create if no id, else update). */
export interface ScriptInput {
  id?: string
  name?: string
  productId?: string
  language?: AppLanguage
  voiceId?: string
  speed?: number
  avatarId?: string
  status?: ScriptStatus
  sections?: Array<{
    id?: string
    type: SectionType
    title?: string
    spokenText?: string
    visualCue?: string
    order?: number
  }>
}

/** Lightweight shape for a scripts list. */
export interface ScriptSummary {
  id: string
  name: string
  productId: string
  language: AppLanguage
  status: ScriptStatus
  sectionCount: number
  updatedAt: string
}

/** Parameters for generating a script via OpenAgentic. */
export interface ScriptGenerateParams {
  productId: string
  sectionTypes: SectionType[]
  language: AppLanguage
  toneNote?: string
}

/**
 * Result of the OpenAgentic key/endpoint check (av5.llm.test).
 *   - { ok: true }            the key + baseUrl + model produced a valid response.
 *   - { ok: false, reason }   plain-language failure (no key, bad key, network).
 */
export type LlmTestResult = { ok: true; note: string } | { ok: false; reason: string }

/** Result of a voice-provider connection probe (av5.voice.test). */
export type VoiceTestResult =
  | { ok: true; note: string }
  | { ok: false; reason: string }

/** Result of generating one section's audio. */
export interface VoiceGenerateResult {
  ok: boolean
  sectionVoice: SectionVoice
  message?: string
}

/** Per-section result entry for the generate-all run. */
export interface VoiceGenerateAllEntry {
  sectionId: string
  ok: boolean
  message?: string
}

export interface VoiceGenerateAllResult {
  results: VoiceGenerateAllEntry[]
}

/**
 * Audio-source descriptor returned to the renderer. Renderer feeds `url` to a
 * standard HTML5 <audio> element; the av5audio:// custom protocol (registered
 * in main) streams the file from userData. Renderer never sees a real fs path.
 */
export interface VoiceAudioSource {
  url: string | null
  format: VoiceFormat | null
}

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
  wavespeed: {
    /** Read-only key check; never submits a generation task (Phase 1.1A). */
    test(): Promise<WaveSpeedTestResult>
  }
  products: {
    list(): Promise<ProductSummary[]>
    get(id: string): Promise<Product | null>
    save(product: ProductInput): Promise<Product>
    delete(id: string): Promise<void>
  }
  scripts: {
    list(): Promise<ScriptSummary[]>
    get(id: string): Promise<Script | null>
    save(input: ScriptInput): Promise<Script>
    delete(id: string): Promise<void>
    generate(params: ScriptGenerateParams): Promise<Script>
  }
  llm: {
    /** Cheap check that the OpenAgentic key + baseUrl + model are usable. */
    test(): Promise<LlmTestResult>
  }
  voice: {
    /** Provider-aware connection probe (uses settings.voice.provider). */
    test(): Promise<VoiceTestResult>
    /** Fetch ElevenLabs voices for the configured key (cached in main). */
    listVoices(): Promise<{ ok: boolean; voices: ElevenLabsVoiceEntry[]; reason?: string }>
    /** Generate one section's audio and persist it. */
    generate(scriptId: string, sectionId: string): Promise<VoiceGenerateResult>
    /** Generate every section sequentially. Persists between each. */
    generateAll(scriptId: string): Promise<VoiceGenerateAllResult>
    /** Get the av5audio:// URL for a section's saved audio (null if none). */
    audioPath(scriptId: string, sectionId: string): Promise<VoiceAudioSource>
    /** Delete one section's audio and reset its voice manifest. */
    clear(scriptId: string, sectionId: string): Promise<VoiceGenerateResult>
  }
}
