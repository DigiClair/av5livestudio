import { app } from 'electron'
import { promises as fs } from 'fs'
import { join, resolve, sep } from 'path'
import type { VoiceFormat } from '../../../types'

/**
 * Section-audio storage (Phase 1.4 — Context/04 §5).
 *
 * Layout under userData (lowercase folder is the Electron-derived productName,
 * see package.json#name):
 *   ~/Library/Application Support/av5livestudio/audio/<scriptId>/<sectionId>.<ext>
 *
 * One file per script section. Writes are atomic (temp file -> rename). Dirs
 * are 0o700, files 0o600 — same posture as the secure/ blob dir.
 *
 * SAFETY: every helper validates that the resolved path stays under audioRoot()
 * before doing fs work. The custom av5audio:// protocol depends on this.
 */

const ALLOWED_EXTS: readonly VoiceFormat[] = ['wav', 'mp3']
// Storage ids must look like ids — no traversal, no separators, no dots.
const ID_PATTERN = /^[A-Za-z0-9_-]+$/

export function audioRoot(): string {
  return join(app.getPath('userData'), 'audio')
}

function audioDir(scriptId: string): string {
  assertSafeId(scriptId)
  return join(audioRoot(), scriptId)
}

function audioFile(scriptId: string, sectionId: string, ext: VoiceFormat): string {
  assertSafeId(sectionId)
  return join(audioDir(scriptId), `${sectionId}.${ext}`)
}

function assertSafeId(id: string): void {
  if (typeof id !== 'string' || id.length === 0 || id.length > 200 || !ID_PATTERN.test(id)) {
    throw new Error('Unsafe audio identifier')
  }
}

function isUnderRoot(absolute: string): boolean {
  const root = resolve(audioRoot())
  const target = resolve(absolute)
  return target === root || target.startsWith(root + sep)
}

async function ensureDir(scriptId: string): Promise<string> {
  const dir = audioDir(scriptId)
  await fs.mkdir(dir, { recursive: true, mode: 0o700 })
  return dir
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await fs.access(path)
    return true
  } catch {
    return false
  }
}

/**
 * Write a section's audio buffer atomically. Removes any other-extension copy
 * for the same section so we never end up with both a .wav and a .mp3.
 */
export async function writeSectionAudio(
  scriptId: string,
  sectionId: string,
  ext: VoiceFormat,
  buffer: Buffer
): Promise<string> {
  if (!ALLOWED_EXTS.includes(ext)) {
    throw new Error('Unsupported audio format')
  }
  await ensureDir(scriptId)
  const target = audioFile(scriptId, sectionId, ext)
  if (!isUnderRoot(target)) {
    throw new Error('Refusing to write outside audio root')
  }
  const tmp = `${target}.tmp`
  await fs.writeFile(tmp, buffer, { mode: 0o600 })
  await fs.rename(tmp, target)

  // Drop the other-format file if present, so audioFilePath stays unambiguous.
  const otherExt: VoiceFormat = ext === 'wav' ? 'mp3' : 'wav'
  const otherFile = audioFile(scriptId, sectionId, otherExt)
  if (await fileExists(otherFile)) {
    await fs.unlink(otherFile).catch(() => {
      /* best-effort cleanup */
    })
  }
  return target
}

/** Resolve the saved audio file for a section, if any. */
export async function audioFilePath(
  scriptId: string,
  sectionId: string
): Promise<{ path: string; ext: VoiceFormat } | null> {
  for (const ext of ALLOWED_EXTS) {
    const candidate = audioFile(scriptId, sectionId, ext)
    if (!isUnderRoot(candidate)) continue
    if (await fileExists(candidate)) {
      return { path: candidate, ext }
    }
  }
  return null
}

export async function deleteSectionAudio(scriptId: string, sectionId: string): Promise<void> {
  for (const ext of ALLOWED_EXTS) {
    const target = audioFile(scriptId, sectionId, ext)
    if (!isUnderRoot(target)) continue
    try {
      await fs.unlink(target)
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') {
        // Ignore EPERM on a missing file but rethrow real errors.
        throw error
      }
    }
  }
}

export async function deleteScriptAudioDir(scriptId: string): Promise<void> {
  let dir: string
  try {
    dir = audioDir(scriptId)
  } catch {
    // Unsafe id — nothing to do.
    return
  }
  if (!isUnderRoot(dir)) return
  try {
    await fs.rm(dir, { recursive: true, force: true })
  } catch {
    /* best-effort cleanup */
  }
}

/**
 * Public helper used by the av5audio:// protocol handler in main. Returns the
 * absolute file path only if it resolves under audioRoot() AND exists.
 */
export async function resolveProtocolPath(
  scriptId: string,
  sectionId: string,
  ext: VoiceFormat
): Promise<string | null> {
  let candidate: string
  try {
    candidate = audioFile(scriptId, sectionId, ext)
  } catch {
    return null
  }
  if (!isUnderRoot(candidate)) return null
  return (await fileExists(candidate)) ? candidate : null
}
