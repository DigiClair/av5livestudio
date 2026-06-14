import { app } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { AppSettings, AppSettingsPatch, AppLanguage } from '../../../types'

/**
 * Non-secret settings storage (Context/04 §5).
 *
 * Persists settings.json under ~/Library/Application Support/AV5LiveStudio/.
 * Writes are atomic (temp file -> rename). Secrets are NEVER stored here — the
 * OBS password and API keys live only in the Keychain (see ../keychain).
 */

const SCHEMA_VERSION = 1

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
  }

  await writeAtomic(next)
  return next
}
