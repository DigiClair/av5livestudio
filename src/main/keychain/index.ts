import { app, safeStorage } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { SecretName, SecretStatus, SecretStatusMap } from '../../../types'

/**
 * Secure secret storage (Context/01 §5, Context/04 §3 + §6).
 *
 * API keys and the OBS password are encrypted with Electron safeStorage (backed
 * by the macOS Keychain) and written as opaque blobs under:
 *   ~/Library/Application Support/AV5LiveStudio/secure/<name>.bin
 *
 * Only the main process ever decrypts a value. The renderer can ask to set or
 * clear a secret and to read its STATUS (set/unset) — never the value. Secret
 * values are never logged, never written to settings.json, never returned to
 * the renderer.
 */

const ALL_SECRETS: readonly SecretName[] = [
  'openagentic',
  'elevenlabs',
  'heygen',
  'wavespeed',
  'obsPassword'
]

function secureDir(): string {
  return join(app.getPath('userData'), 'secure')
}

function secretFile(name: SecretName): string {
  return join(secureDir(), `${name}.bin`)
}

/** Reject anything not in the known allow-list (renderer input is untrusted). */
function assertKnownSecret(name: string): asserts name is SecretName {
  if (!ALL_SECRETS.includes(name as SecretName)) {
    throw new Error('Unknown secret name')
  }
}

async function ensureSecureDir(): Promise<void> {
  // 0700: only the current user can read the encrypted blobs.
  await fs.mkdir(secureDir(), { recursive: true, mode: 0o700 })
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await fs.access(path)
    return true
  } catch {
    return false
  }
}

export async function hasSecret(name: SecretName): Promise<boolean> {
  assertKnownSecret(name)
  return fileExists(secretFile(name))
}

export async function getSecretStatus(name: SecretName): Promise<SecretStatus> {
  return (await hasSecret(name)) ? 'set' : 'unset'
}

export async function getAllStatuses(): Promise<SecretStatusMap> {
  const entries = await Promise.all(
    ALL_SECRETS.map(async (name) => [name, await getSecretStatus(name)] as const)
  )
  return Object.fromEntries(entries) as SecretStatusMap
}

export async function setSecret(name: SecretName, value: string): Promise<void> {
  assertKnownSecret(name)
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error('A non-empty value is required')
  }
  if (!safeStorage.isEncryptionAvailable()) {
    // On macOS this is backed by the Keychain; if it is unavailable we refuse
    // rather than write plaintext.
    throw new Error('Secure storage is not available on this system')
  }
  await ensureSecureDir()
  const encrypted = safeStorage.encryptString(value)
  // Atomic write: temp file -> rename, so a crash can't leave a partial blob.
  const target = secretFile(name)
  const tmp = `${target}.tmp`
  await fs.writeFile(tmp, encrypted, { mode: 0o600 })
  await fs.rename(tmp, target)
}

/**
 * Decrypt and return a secret value. MAIN-PROCESS USE ONLY. Never expose this
 * over IPC. Returns null if the secret is not set.
 */
export async function readSecretValue(name: SecretName): Promise<string | null> {
  assertKnownSecret(name)
  if (!(await fileExists(secretFile(name)))) return null
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Secure storage is not available on this system')
  }
  const blob = await fs.readFile(secretFile(name))
  return safeStorage.decryptString(blob)
}

export async function deleteSecret(name: SecretName): Promise<void> {
  assertKnownSecret(name)
  try {
    await fs.unlink(secretFile(name))
  } catch (error: unknown) {
    // Deleting a key that isn't there is a no-op success.
    if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') {
      throw error
    }
  }
}
