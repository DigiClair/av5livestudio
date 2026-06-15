import { app } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import { randomUUID } from 'crypto'
import type {
  AppLanguage,
  AvatarAspectRatio,
  AvatarEngine,
  AvatarProvider,
  AvatarResolution,
  Script,
  ScriptInput,
  ScriptSection,
  ScriptStatus,
  ScriptSummary,
  SectionAvatar,
  SectionAvatarStatus,
  SectionType,
  SectionVoice,
  SectionVoiceStatus,
  VoiceFormat,
  VoiceProvider
} from '../../../types'
import { deleteScriptAudioDir } from './audio'
import { deleteScriptVideoDir } from './video'

/**
 * Script storage (Context/01 §5, Context/04 §5).
 *
 * One JSON file per script at:
 *   ~/Library/Application Support/AV5LiveStudio/scripts/<id>.json
 *
 * Atomic write (temp -> rename) with a .backup copy before overwrite — same
 * pattern as products. Plain script knowledge, no secrets.
 */

const SCHEMA_VERSION = 3

const VALID_VOICE_STATUSES: readonly SectionVoiceStatus[] = [
  'none',
  'generating',
  'ready',
  'error'
]

const VALID_VOICE_PROVIDERS: readonly VoiceProvider[] = ['elevenlabs', 'wavespeed']

const VALID_VOICE_FORMATS: readonly VoiceFormat[] = ['wav', 'mp3']

const VALID_AVATAR_STATUSES: readonly SectionAvatarStatus[] = [
  'none',
  'uploading',
  'rendering',
  'downloading',
  'ready',
  'error'
]

const VALID_AVATAR_PROVIDERS: readonly AvatarProvider[] = ['heygen']
const VALID_AVATAR_ASPECTS: readonly AvatarAspectRatio[] = ['9:16', '16:9', '1:1']
const VALID_AVATAR_RESOLUTIONS: readonly AvatarResolution[] = ['720p', '1080p']
const VALID_AVATAR_ENGINES: readonly AvatarEngine[] = ['avatar_iv', 'avatar_v']

function defaultSectionVoice(): SectionVoice {
  return {
    status: 'none',
    provider: 'elevenlabs',
    voice: '',
    model: '',
    format: 'wav',
    path: null,
    durationMs: null,
    generatedAt: null,
    error: null
  }
}

function isVoiceStatus(v: unknown): v is SectionVoiceStatus {
  return VALID_VOICE_STATUSES.includes(v as SectionVoiceStatus)
}
function isVoiceProvider(v: unknown): v is VoiceProvider {
  return VALID_VOICE_PROVIDERS.includes(v as VoiceProvider)
}
function isVoiceFormat(v: unknown): v is VoiceFormat {
  return VALID_VOICE_FORMATS.includes(v as VoiceFormat)
}
function isAvatarStatus(v: unknown): v is SectionAvatarStatus {
  return VALID_AVATAR_STATUSES.includes(v as SectionAvatarStatus)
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
function isAvatarEngine(v: unknown): v is AvatarEngine {
  return VALID_AVATAR_ENGINES.includes(v as AvatarEngine)
}

function defaultSectionAvatar(): SectionAvatar {
  return {
    status: 'none',
    provider: 'heygen',
    avatarId: '',
    avatarName: '',
    aspectRatio: '9:16',
    resolution: '1080p',
    engineUsed: null,
    path: null,
    heygenVideoId: null,
    heygenAssetId: null,
    durationMs: null,
    generatedAt: null,
    error: null
  }
}

/** Coerce arbitrary JSON into a well-formed SectionAvatar (Phase 1.5 migration). */
function normalizeSectionAvatar(raw: unknown): SectionAvatar {
  if (!raw || typeof raw !== 'object') return defaultSectionAvatar()
  const o = raw as Record<string, unknown>
  return {
    status: isAvatarStatus(o.status) ? o.status : 'none',
    provider: isAvatarProvider(o.provider) ? o.provider : 'heygen',
    avatarId: typeof o.avatarId === 'string' ? o.avatarId : '',
    avatarName: typeof o.avatarName === 'string' ? o.avatarName : '',
    aspectRatio: isAvatarAspect(o.aspectRatio) ? o.aspectRatio : '9:16',
    resolution: isAvatarResolution(o.resolution) ? o.resolution : '1080p',
    engineUsed: isAvatarEngine(o.engineUsed) ? o.engineUsed : null,
    path: typeof o.path === 'string' && o.path.length > 0 ? o.path : null,
    heygenVideoId:
      typeof o.heygenVideoId === 'string' && o.heygenVideoId.length > 0
        ? o.heygenVideoId
        : null,
    heygenAssetId:
      typeof o.heygenAssetId === 'string' && o.heygenAssetId.length > 0
        ? o.heygenAssetId
        : null,
    durationMs:
      typeof o.durationMs === 'number' && Number.isFinite(o.durationMs)
        ? o.durationMs
        : null,
    generatedAt: typeof o.generatedAt === 'string' ? o.generatedAt : null,
    error: typeof o.error === 'string' && o.error.length > 0 ? o.error : null
  }
}

/** Coerce arbitrary JSON into a well-formed SectionVoice (Phase 1.4 migration). */
function normalizeSectionVoice(raw: unknown): SectionVoice {
  if (!raw || typeof raw !== 'object') return defaultSectionVoice()
  const o = raw as Record<string, unknown>
  return {
    status: isVoiceStatus(o.status) ? o.status : 'none',
    provider: isVoiceProvider(o.provider) ? o.provider : 'elevenlabs',
    voice: typeof o.voice === 'string' ? o.voice : '',
    model: typeof o.model === 'string' ? o.model : '',
    format: isVoiceFormat(o.format) ? o.format : 'wav',
    path: typeof o.path === 'string' && o.path.length > 0 ? o.path : null,
    durationMs:
      typeof o.durationMs === 'number' && Number.isFinite(o.durationMs)
        ? o.durationMs
        : null,
    generatedAt: typeof o.generatedAt === 'string' ? o.generatedAt : null,
    error: typeof o.error === 'string' && o.error.length > 0 ? o.error : null
  }
}

const VALID_SECTION_TYPES: readonly SectionType[] = [
  'welcome',
  'intro',
  'benefit',
  'proof',
  'objection',
  'faq',
  'offer',
  'cta',
  'transition',
  'closing'
]

const VALID_STATUSES: readonly ScriptStatus[] = [
  'draft',
  'generated',
  'voice_ready',
  'avatar_ready',
  'live_ready'
]

function scriptsDir(): string {
  return join(app.getPath('userData'), 'scripts')
}

function scriptFile(id: string): string {
  return join(scriptsDir(), `${id}.json`)
}

function nowIso(): string {
  return new Date().toISOString()
}

async function ensureDir(): Promise<void> {
  await fs.mkdir(scriptsDir(), { recursive: true })
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await fs.access(path)
    return true
  } catch {
    return false
  }
}

function isLanguage(v: unknown): v is AppLanguage {
  return v === 'en' || v === 'ms'
}

function isSectionType(v: unknown): v is SectionType {
  return VALID_SECTION_TYPES.includes(v as SectionType)
}

function isStatus(v: unknown): v is ScriptStatus {
  return VALID_STATUSES.includes(v as ScriptStatus)
}

/** Clean an incoming sections array into well-formed, ordered ScriptSections. */
function normalizeSections(raw: unknown): ScriptSection[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((s): s is Record<string, unknown> => Boolean(s) && typeof s === 'object')
    .filter((s) => isSectionType(s.type))
    .map((s, index) => ({
      id: typeof s.id === 'string' && s.id.length > 0 ? s.id : randomUUID(),
      type: s.type as SectionType,
      title: typeof s.title === 'string' ? s.title : '',
      spokenText: typeof s.spokenText === 'string' ? s.spokenText : '',
      visualCue:
        typeof s.visualCue === 'string' && s.visualCue.trim().length > 0
          ? s.visualCue
          : undefined,
      order: Number.isInteger(s.order) ? (s.order as number) : index,
      voice: normalizeSectionVoice(s.voice),
      avatar: normalizeSectionAvatar(s.avatar)
    }))
    .sort((a, b) => a.order - b.order)
    .map((s, index) => ({ ...s, order: index }))
}

function normalize(raw: unknown, id: string, createdAt: string): Script {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    id,
    name: typeof o.name === 'string' && o.name.trim().length > 0 ? o.name.trim() : 'Untitled script',
    productId: typeof o.productId === 'string' ? o.productId : '',
    language: isLanguage(o.language) ? o.language : 'en',
    voiceId: typeof o.voiceId === 'string' ? o.voiceId : undefined,
    speed: typeof o.speed === 'number' ? o.speed : undefined,
    avatarId: typeof o.avatarId === 'string' ? o.avatarId : undefined,
    status: isStatus(o.status) ? o.status : 'draft',
    sections: normalizeSections(o.sections),
    schemaVersion: SCHEMA_VERSION,
    createdAt,
    updatedAt: nowIso()
  }
}

/**
 * Recompute the script-level status from per-section voice + avatar statuses
 * (Phase 1.4/1.5 — Context/04 done-rules):
 *
 *   draft -> generated -> voice_ready -> avatar_ready
 *
 * Promotion rules:
 *   - generated   -> voice_ready  when every section voice.status === 'ready'
 *   - voice_ready -> avatar_ready when every section avatar.status === 'ready'
 *
 * Demotion rules (when a section's manifest goes away or errors):
 *   - voice_ready -> generated   when any section voice.status != 'ready'
 *   - avatar_ready -> voice_ready when any section avatar.status != 'ready'
 *     (and voice still all-ready) — falls further to 'generated' if voice
 *     also slips on the same tick.
 *
 * 'draft' and 'live_ready' are never auto-changed.
 */
export function recomputeAggregateStatus(script: Script): Script {
  if (script.status === 'draft' || script.status === 'live_ready') return script
  if (script.sections.length === 0) {
    // No sections = nothing to be ready about; collapse back to 'generated'
    // unless we're already at draft/live_ready.
    return script.status === 'generated' ? script : { ...script, status: 'generated' }
  }
  const allVoiceReady = script.sections.every((s) => s.voice?.status === 'ready')
  const allAvatarReady = script.sections.every((s) => s.avatar?.status === 'ready')

  let next: ScriptStatus
  if (allVoiceReady && allAvatarReady) next = 'avatar_ready'
  else if (allVoiceReady) next = 'voice_ready'
  else next = 'generated'

  if (next === script.status) return script
  return { ...script, status: next }
}

async function writeAtomic(script: Script): Promise<void> {
  await ensureDir()
  const target = scriptFile(script.id)
  if (await fileExists(target)) {
    await fs.copyFile(target, `${target}.backup`).catch(() => {
      /* best-effort backup */
    })
  }
  const tmp = `${target}.tmp`
  await fs.writeFile(tmp, JSON.stringify(script, null, 2), 'utf8')
  await fs.rename(tmp, target)
}

/* ------------------------------ public API ----------------------------- */

export async function listScripts(): Promise<ScriptSummary[]> {
  try {
    const entries = await fs.readdir(scriptsDir())
    const ids = entries
      .filter((f) => f.endsWith('.json') && !f.endsWith('.backup'))
      .map((f) => f.slice(0, -'.json'.length))
    const scripts = await Promise.all(ids.map((id) => getScript(id)))
    return scripts
      .filter((s): s is Script => s !== null)
      .map((s) => ({
        id: s.id,
        name: s.name,
        productId: s.productId,
        language: s.language,
        status: s.status,
        sectionCount: s.sections.length,
        updatedAt: s.updatedAt
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return []
    throw error
  }
}

export async function getScript(id: string): Promise<Script | null> {
  if (typeof id !== 'string' || id.trim().length === 0) return null
  try {
    const text = await fs.readFile(scriptFile(id), 'utf8')
    const parsed = JSON.parse(text) as Record<string, unknown>
    const createdAt = typeof parsed.createdAt === 'string' ? parsed.createdAt : nowIso()
    const script = normalize(parsed, id, createdAt)
    script.updatedAt =
      typeof parsed.updatedAt === 'string' ? parsed.updatedAt : script.updatedAt
    return script
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return null
    return null
  }
}

/** Create (no id) or update (existing id). Returns the saved script. */
export async function saveScript(input: ScriptInput): Promise<Script> {
  if (!input || typeof input !== 'object') {
    throw new Error('Invalid script data.')
  }
  const isUpdate = typeof input.id === 'string' && input.id.trim().length > 0
  const id = isUpdate ? (input.id as string) : randomUUID()

  let createdAt = nowIso()
  if (isUpdate) {
    const existing = await getScript(id)
    if (existing) createdAt = existing.createdAt
  }

  const script = normalize(input, id, createdAt)
  await writeAtomic(script)
  return script
}

export async function deleteScript(id: string): Promise<void> {
  if (typeof id !== 'string' || id.trim().length === 0) {
    throw new Error('Invalid script id.')
  }
  try {
    await fs.unlink(scriptFile(id))
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error
  }
  await fs.unlink(`${scriptFile(id)}.backup`).catch(() => {
    /* no backup */
  })
  // Phase 1.4: tear down any per-section audio that lived alongside the script.
  await deleteScriptAudioDir(id)
  // Phase 1.5: tear down any per-section video that lived alongside the script.
  await deleteScriptVideoDir(id)
}
