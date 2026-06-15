import { app } from 'electron'
import { promises as fs } from 'fs'
import { join, resolve, sep } from 'path'

/**
 * Section-video storage (Phase 1.5 — Context/04 §5).
 *
 * Layout under userData (lowercase folder is the Electron-derived productName,
 * see package.json#name):
 *   ~/Library/Application Support/av5livestudio/video/<scriptId>/<sectionId>.mp4
 *
 * One file per script section. Writes are atomic (temp file -> rename). Dirs
 * are 0o700, files 0o600 — same posture as the secure/ blob dir and audio/
 * dir. Mirrors src/main/storage/audio.ts intentionally; the only differences
 * are the root folder name and the single allowed extension.
 *
 * SAFETY: every helper validates that the resolved path stays under
 * videoRoot() before doing fs work. The custom av5video:// protocol depends
 * on this.
 */

const ALLOWED_EXTS = ['mp4'] as const
type VideoExt = (typeof ALLOWED_EXTS)[number]
// Storage ids must look like ids — no traversal, no separators, no dots.
const ID_PATTERN = /^[A-Za-z0-9_-]+$/

export function videoRoot(): string {
  return join(app.getPath('userData'), 'video')
}

function videoDir(scriptId: string): string {
  assertSafeId(scriptId)
  return join(videoRoot(), scriptId)
}

function videoFile(scriptId: string, sectionId: string, ext: VideoExt = 'mp4'): string {
  assertSafeId(sectionId)
  return join(videoDir(scriptId), `${sectionId}.${ext}`)
}

function assertSafeId(id: string): void {
  if (typeof id !== 'string' || id.length === 0 || id.length > 200 || !ID_PATTERN.test(id)) {
    throw new Error('Unsafe video identifier')
  }
}

function isUnderRoot(absolute: string): boolean {
  const root = resolve(videoRoot())
  const target = resolve(absolute)
  return target === root || target.startsWith(root + sep)
}

async function ensureDir(scriptId: string): Promise<string> {
  const dir = videoDir(scriptId)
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

/** Write a section's video buffer atomically. */
export async function writeSectionVideo(
  scriptId: string,
  sectionId: string,
  buffer: Buffer
): Promise<string> {
  await ensureDir(scriptId)
  const target = videoFile(scriptId, sectionId, 'mp4')
  if (!isUnderRoot(target)) {
    throw new Error('Refusing to write outside video root')
  }
  const tmp = `${target}.tmp`
  await fs.writeFile(tmp, buffer, { mode: 0o600 })
  await fs.rename(tmp, target)
  return target
}

/** Resolve the saved video file for a section, if any. */
export async function videoFilePath(
  scriptId: string,
  sectionId: string
): Promise<{ path: string; ext: VideoExt } | null> {
  const candidate = videoFile(scriptId, sectionId, 'mp4')
  if (!isUnderRoot(candidate)) return null
  return (await fileExists(candidate)) ? { path: candidate, ext: 'mp4' } : null
}

export async function deleteSectionVideo(scriptId: string, sectionId: string): Promise<void> {
  const target = videoFile(scriptId, sectionId, 'mp4')
  if (!isUnderRoot(target)) return
  try {
    await fs.unlink(target)
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error
  }
}

export async function deleteScriptVideoDir(scriptId: string): Promise<void> {
  let dir: string
  try {
    dir = videoDir(scriptId)
  } catch {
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
 * Public helper used by the av5video:// protocol handler in main. Returns the
 * absolute file path only if it resolves under videoRoot() AND exists.
 */
export async function resolveProtocolPath(
  scriptId: string,
  sectionId: string,
  ext: VideoExt = 'mp4'
): Promise<string | null> {
  let candidate: string
  try {
    candidate = videoFile(scriptId, sectionId, ext)
  } catch {
    return null
  }
  if (!isUnderRoot(candidate)) return null
  return (await fileExists(candidate)) ? candidate : null
}
