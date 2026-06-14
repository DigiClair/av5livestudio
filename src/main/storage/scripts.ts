import { app } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import { randomUUID } from 'crypto'
import type {
  AppLanguage,
  Script,
  ScriptInput,
  ScriptSection,
  ScriptStatus,
  ScriptSummary,
  SectionType
} from '../../../types'

/**
 * Script storage (Context/01 §5, Context/04 §5).
 *
 * One JSON file per script at:
 *   ~/Library/Application Support/AV5LiveStudio/scripts/<id>.json
 *
 * Atomic write (temp -> rename) with a .backup copy before overwrite — same
 * pattern as products. Plain script knowledge, no secrets.
 */

const SCHEMA_VERSION = 1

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
      order: Number.isInteger(s.order) ? (s.order as number) : index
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
}
