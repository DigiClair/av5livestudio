import { promises as fs } from 'fs'
import { protocol } from 'electron'
import { resolveProtocolPath } from '../storage/audio'
import type { VoiceFormat } from '../../../types'

/**
 * Custom av5audio:// protocol (Phase 1.4 — Context/04 §3 security).
 *
 * Renderer playback strategy chosen: option (c) from the build prompt — a
 * privileged custom protocol registered in main that streams files from
 * userData/audio/ ONLY. The renderer never sees a real fs path; it just feeds
 * `av5audio://<scriptId>/<sectionId>.<ext>` to a standard <audio> element.
 *
 * URL grammar:
 *   av5audio://<scriptId>/<sectionId>.<wav|mp3>
 *
 * Anything outside that grammar — including `..`, leading dots, or unknown
 * extensions — is rejected before we touch the filesystem. resolveProtocolPath
 * additionally validates that the resolved absolute path stays under the
 * audio root.
 */

const MAX_ID_LEN = 200
const ID_PATTERN = /^[A-Za-z0-9_-]+$/

function statusResponse(status: number, message: string): Response {
  return new Response(message, { status })
}

function mimeFor(ext: VoiceFormat): string {
  return ext === 'wav' ? 'audio/wav' : 'audio/mpeg'
}

function parseAv5AudioUrl(rawUrl: string):
  | { scriptId: string; sectionId: string; ext: VoiceFormat }
  | null {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }
  if (url.protocol !== 'av5audio:') return null
  // host is the scriptId, pathname is /<sectionId>.<ext>
  const scriptId = decodeURIComponent(url.hostname || '')
  if (!scriptId || scriptId.length > MAX_ID_LEN || !ID_PATTERN.test(scriptId)) return null
  const path = url.pathname.replace(/^\//, '')
  const m = path.match(/^([A-Za-z0-9_-]+)\.(wav|mp3)$/)
  if (!m) return null
  const sectionId = m[1]
  if (sectionId.length > MAX_ID_LEN) return null
  const ext = m[2] as VoiceFormat
  return { scriptId, sectionId, ext }
}

/**
 * Register the protocol AND its handler. The privileged-scheme registration
 * MUST happen before app.whenReady() — the caller in src/main/index.ts wires
 * that up via registerAv5AudioPrivilege() at module load time.
 */
export function registerAv5AudioHandler(): void {
  protocol.handle('av5audio', async (request) => {
    const parsed = parseAv5AudioUrl(request.url)
    if (!parsed) return statusResponse(400, 'Bad audio URL')
    const target = await resolveProtocolPath(parsed.scriptId, parsed.sectionId, parsed.ext)
    if (!target) return statusResponse(404, 'Audio not found')
    try {
      const data = await fs.readFile(target)
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': mimeFor(parsed.ext),
          'Content-Length': String(data.byteLength),
          'Cache-Control': 'no-store'
        }
      })
    } catch {
      return statusResponse(500, 'Could not read audio')
    }
  })
}

/**
 * Mark av5audio:// as a standard, secure scheme that supports streaming. MUST
 * be called before app.whenReady() (Electron requirement).
 */
export function registerAv5AudioPrivilege(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'av5audio',
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        bypassCSP: false
      }
    }
  ])
}
