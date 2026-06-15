import { app } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import type {
  AppSettings,
  AppSettingsPatch,
  AppLanguage,
  AvatarAspectRatio,
  AvatarProvider,
  AvatarResolution,
  AvatarType,
  VoiceProvider
} from '../../../types'

/**
 * Non-secret settings storage (Context/04 §5).
 *
 * Persists settings.json under userData. Writes are atomic (temp file ->
 * rename). Secrets are NEVER stored here — the OBS password and API keys live
 * only in the Keychain (see ../keychain).
 *
 * Phase 1.5: added `avatar` (HeyGen) section. Schema bumped 3->4. normalize()
 * silently fills the avatar defaults for older settings.
 */

const SCHEMA_VERSION = 4

const VALID_VOICE_PROVIDERS: readonly VoiceProvider[] = ['elevenlabs', 'wavespeed']

/** Models we accept for the ElevenLabs picker. Conservative allow-list. */
const VALID_ELEVENLABS_MODELS: readonly string[] = [
  'eleven_multilingual_v2',
  'eleven_turbo_v2_5',
  'eleven_turbo_v2',
  'eleven_monolingual_v1'
]

const VALID_AVATAR_PROVIDERS: readonly AvatarProvider[] = ['heygen']
const VALID_AVATAR_ASPECTS: readonly AvatarAspectRatio[] = ['9:16', '16:9', '1:1']
const VALID_AVATAR_RESOLUTIONS: readonly AvatarResolution[] = ['720p', '1080p']
const VALID_AVATAR_TYPES: readonly AvatarType[] = [
  'photo_avatar',
  'digital_twin',
  'studio_avatar',
  'unknown'
]

const SETTINGS_DEFAULTS: Omit<AppSettings, 'createdAt' | 'updatedAt'> = {
  schemaVersion: SCHEMA_VERSION,
  language: 'en',
  defaultVoice: '',
  obs: {
    host: '127.0.0.1',
    port: 4455
  },
  llm: {
    // OpenAI-compatible default; point at the real OpenAgentic endpoint here.
    baseUrl: 'https://api.openagentic.com/v1',
    model: 'gpt-4o-mini'
  },
  voice: {
    provider: 'elevenlabs',
    elevenlabs: {
      voiceId: '',
      voiceName: '',
      modelId: 'eleven_multilingual_v2'
    },
    wavespeed: {
      model: '',
      voiceId: ''
    }
  },
  avatar: {
    provider: 'heygen',
    heygen: {
      avatarId: '',
      avatarName: '',
      avatarType: undefined,
      aspectRatio: '9:16',
      resolution: '1080p',
      preferAvatarV: true
    }
  }
}

function settingsFile(): string {
  return join(app.getPath('userData'), 'settings.json')
}

function nowIso(): string {
  return new Date().toISOString()
}

function isLanguage(value: unknown): value is AppLanguage {
  return value === 'en' || value === 'ms'
}

function isVoiceProvider(v: unknown): v is VoiceProvider {
  return VALID_VOICE_PROVIDERS.includes(v as VoiceProvider)
}

function isElevenLabsModel(v: unknown): v is string {
  return typeof v === 'string' && VALID_ELEVENLABS_MODELS.includes(v)
}

function isAvatarProvider(v: unknown): v is AvatarProvider {
  return VALID_AVATAR_PROVIDERS.includes(v as AvatarProvider)
}

function isAvatarAspect(v: unknown): v is AvatarAspectRatio {
  return VALID_AVATAR_ASPECTS.includes(v as AvatarAspectRatio)
}

function isAvatarResolution(v: unknown): v is AvatarResolution {
  return VALID_AVATAR_RESOLUTIONS.includes(v as AvatarResolution)
}

function isAvatarType(v: unknown): v is AvatarType {
  return VALID_AVATAR_TYPES.includes(v as AvatarType)
}

function trimmedString(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t.length > 0 ? t : null
}

/** Coerce arbitrary parsed JSON into a valid AppSettings, filling gaps. */
function normalize(raw: unknown): AppSettings {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const obs = (obj.obs && typeof obj.obs === 'object' ? obj.obs : {}) as Record<
    string,
    unknown
  >
  const llm = (obj.llm && typeof obj.llm === 'object' ? obj.llm : {}) as Record<
    string,
    unknown
  >
  const voice = (obj.voice && typeof obj.voice === 'object' ? obj.voice : {}) as Record<
    string,
    unknown
  >
  const eleven = (voice.elevenlabs && typeof voice.elevenlabs === 'object'
    ? voice.elevenlabs
    : {}) as Record<string, unknown>
  const wave = (voice.wavespeed && typeof voice.wavespeed === 'object'
    ? voice.wavespeed
    : {}) as Record<string, unknown>
  const avatar = (obj.avatar && typeof obj.avatar === 'object' ? obj.avatar : {}) as Record<
    string,
    unknown
  >
  const heygen = (avatar.heygen && typeof avatar.heygen === 'object'
    ? avatar.heygen
    : {}) as Record<string, unknown>

  const port = Number(obs.port)
  return {
    schemaVersion: SCHEMA_VERSION,
    language: isLanguage(obj.language) ? obj.language : SETTINGS_DEFAULTS.language,
    defaultVoice:
      typeof obj.defaultVoice === 'string'
        ? obj.defaultVoice
        : SETTINGS_DEFAULTS.defaultVoice,
    obs: {
      host:
        typeof obs.host === 'string' && obs.host.trim().length > 0
          ? obs.host.trim()
          : SETTINGS_DEFAULTS.obs.host,
      port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : SETTINGS_DEFAULTS.obs.port
    },
    llm: {
      baseUrl:
        typeof llm.baseUrl === 'string' && llm.baseUrl.trim().length > 0
          ? llm.baseUrl.trim()
          : SETTINGS_DEFAULTS.llm.baseUrl,
      model:
        typeof llm.model === 'string' && llm.model.trim().length > 0
          ? llm.model.trim()
          : SETTINGS_DEFAULTS.llm.model
    },
    voice: {
      provider: isVoiceProvider(voice.provider)
        ? voice.provider
        : SETTINGS_DEFAULTS.voice.provider,
      elevenlabs: {
        voiceId: trimmedString(eleven.voiceId) ?? SETTINGS_DEFAULTS.voice.elevenlabs.voiceId,
        voiceName:
          typeof eleven.voiceName === 'string'
            ? eleven.voiceName
            : SETTINGS_DEFAULTS.voice.elevenlabs.voiceName,
        modelId: isElevenLabsModel(eleven.modelId)
          ? eleven.modelId
          : SETTINGS_DEFAULTS.voice.elevenlabs.modelId
      },
      wavespeed: {
        model: trimmedString(wave.model) ?? SETTINGS_DEFAULTS.voice.wavespeed.model,
        voiceId: trimmedString(wave.voiceId) ?? SETTINGS_DEFAULTS.voice.wavespeed.voiceId
      }
    },
    avatar: {
      provider: isAvatarProvider(avatar.provider)
        ? avatar.provider
        : SETTINGS_DEFAULTS.avatar.provider,
      heygen: {
        avatarId:
          trimmedString(heygen.avatarId) ?? SETTINGS_DEFAULTS.avatar.heygen.avatarId,
        avatarName:
          typeof heygen.avatarName === 'string'
            ? heygen.avatarName
            : SETTINGS_DEFAULTS.avatar.heygen.avatarName,
        avatarType: isAvatarType(heygen.avatarType) ? heygen.avatarType : undefined,
        aspectRatio: isAvatarAspect(heygen.aspectRatio)
          ? heygen.aspectRatio
          : SETTINGS_DEFAULTS.avatar.heygen.aspectRatio,
        resolution: isAvatarResolution(heygen.resolution)
          ? heygen.resolution
          : SETTINGS_DEFAULTS.avatar.heygen.resolution,
        preferAvatarV:
          typeof heygen.preferAvatarV === 'boolean'
            ? heygen.preferAvatarV
            : SETTINGS_DEFAULTS.avatar.heygen.preferAvatarV
      }
    },
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : nowIso(),
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : nowIso()
  }
}

async function writeAtomic(settings: AppSettings): Promise<void> {
  const target = settingsFile()
  const tmp = `${target}.tmp`
  await fs.mkdir(app.getPath('userData'), { recursive: true })
  await fs.writeFile(tmp, JSON.stringify(settings, null, 2), 'utf8')
  await fs.rename(tmp, target)
}

export async function getSettings(): Promise<AppSettings> {
  try {
    const text = await fs.readFile(settingsFile(), 'utf8')
    return normalize(JSON.parse(text))
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
      // First run: create defaults so the file exists for next time.
      const fresh: AppSettings = {
        ...SETTINGS_DEFAULTS,
        createdAt: nowIso(),
        updatedAt: nowIso()
      }
      await writeAtomic(fresh)
      return fresh
    }
    // Corrupt JSON or other read error: fall back to defaults rather than crash.
    return {
      ...SETTINGS_DEFAULTS,
      createdAt: nowIso(),
      updatedAt: nowIso()
    }
  }
}

/** Apply a validated patch and persist. Unknown/invalid fields are ignored. */
export async function updateSettings(patch: AppSettingsPatch): Promise<AppSettings> {
  const current = await getSettings()
  const next: AppSettings = {
    ...current,
    schemaVersion: SCHEMA_VERSION,
    updatedAt: nowIso()
  }

  if (patch && typeof patch === 'object') {
    if (isLanguage(patch.language)) {
      next.language = patch.language
    }
    if (typeof patch.defaultVoice === 'string') {
      next.defaultVoice = patch.defaultVoice
    }
    if (patch.obs && typeof patch.obs === 'object') {
      if (typeof patch.obs.host === 'string' && patch.obs.host.trim().length > 0) {
        next.obs.host = patch.obs.host.trim()
      }
      const p = Number(patch.obs.port)
      if (Number.isInteger(p) && p > 0 && p <= 65535) {
        next.obs.port = p
      }
    }
    if (patch.llm && typeof patch.llm === 'object') {
      if (typeof patch.llm.baseUrl === 'string' && patch.llm.baseUrl.trim().length > 0) {
        next.llm.baseUrl = patch.llm.baseUrl.trim()
      }
      if (typeof patch.llm.model === 'string' && patch.llm.model.trim().length > 0) {
        next.llm.model = patch.llm.model.trim()
      }
    }
    if (patch.voice && typeof patch.voice === 'object') {
      if (isVoiceProvider(patch.voice.provider)) {
        next.voice.provider = patch.voice.provider
      }
      const elevenPatch = patch.voice.elevenlabs
      if (elevenPatch && typeof elevenPatch === 'object') {
        if (typeof elevenPatch.voiceId === 'string') {
          // Allow empty string to clear the selection.
          next.voice.elevenlabs.voiceId = elevenPatch.voiceId.trim()
        }
        if (typeof elevenPatch.voiceName === 'string') {
          next.voice.elevenlabs.voiceName = elevenPatch.voiceName
        }
        if (isElevenLabsModel(elevenPatch.modelId)) {
          next.voice.elevenlabs.modelId = elevenPatch.modelId
        }
      }
      const wavePatch = patch.voice.wavespeed
      if (wavePatch && typeof wavePatch === 'object') {
        if (typeof wavePatch.model === 'string') {
          next.voice.wavespeed.model = wavePatch.model.trim()
        }
        if (typeof wavePatch.voiceId === 'string') {
          next.voice.wavespeed.voiceId = wavePatch.voiceId.trim()
        }
      }
    }
    if (patch.avatar && typeof patch.avatar === 'object') {
      if (isAvatarProvider(patch.avatar.provider)) {
        next.avatar.provider = patch.avatar.provider
      }
      const heygenPatch = patch.avatar.heygen
      if (heygenPatch && typeof heygenPatch === 'object') {
        if (typeof heygenPatch.avatarId === 'string') {
          // Empty string allowed to clear the selection.
          next.avatar.heygen.avatarId = heygenPatch.avatarId.trim()
        }
        if (typeof heygenPatch.avatarName === 'string') {
          next.avatar.heygen.avatarName = heygenPatch.avatarName
        }
        if (isAvatarType(heygenPatch.avatarType)) {
          next.avatar.heygen.avatarType = heygenPatch.avatarType
        } else if (heygenPatch.avatarType === undefined) {
          next.avatar.heygen.avatarType = undefined
        }
        if (isAvatarAspect(heygenPatch.aspectRatio)) {
          next.avatar.heygen.aspectRatio = heygenPatch.aspectRatio
        }
        if (isAvatarResolution(heygenPatch.resolution)) {
          next.avatar.heygen.resolution = heygenPatch.resolution
        }
        if (typeof heygenPatch.preferAvatarV === 'boolean') {
          next.avatar.heygen.preferAvatarV = heygenPatch.preferAvatarV
        }
      }
    }
  }

  await writeAtomic(next)
  return next
}
