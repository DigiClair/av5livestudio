import { promises as fs } from 'fs'
import { protocol } from 'electron'
import { resolveProtocolPath } from '../storage/video'

/**
 * Custom av5video:// protocol (Phase 1.5 — Context/04 §3 security).
 *
 * Mirrors src/main/voice/protocol.ts. Renderer playback strategy: a privileged
 * custom protocol registered in main that streams files from
 * userData/video/ ONLY. The renderer never sees a real fs path; it just feeds
 * `av5video://<scriptId>/<sectionId>.mp4` to a standard <video> element.
 *
 * URL grammar:
 *   av5video://<scriptId>/<sectionId>.mp4
 *
 * Anything outside that grammar — including `..`, leading dots, or unknown
 * extensions — is rejected before we touch the filesystem. resolveProtocolPath
 * additionally validates that the resolved absolute path stays under the
 * video root.
 *
 * NOTE — Phase 1.4 lesson: registering the privileged scheme alone is NOT
 * enough. The renderer's CSP must include `media-src 'self' av5video:` or the
 * <video> element will silently refuse to load even though the handler
 * returns 200. See src/renderer/index.html.
 */

const MAX_ID_LEN = 200
const ID_PATTERN = /^[A-Za-z0-9_-]+$/

function statusResponse(status: number, message: string): Response {
  return new Response(message, { status })
}

function parseAv5VideoUrl(rawUrl: string):
  | { scriptId: string; sectionId: string; ext: 'mp4' }
  | null {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }
  if (url.protocol !== 'av5video:') return null
  // host is the scriptId, pathname is /<sectionId>.mp4
  const scriptId = decodeURIComponent(url.hostname || '')
  if (!scriptId || scriptId.length > MAX_ID_LEN || !ID_PATTERN.test(scriptId)) return null
  const path = url.pathname.replace(/^\//, '')
  const m = path.match(/^([A-Za-z0-9_-]+)\.(mp4)$/)
  if (!m) return null
  const sectionId = m[1]
  if (sectionId.length > MAX_ID_LEN) return null
  return { scriptId, sectionId, ext: 'mp4' }
}

/**
 * Register the protocol AND its handler. The privileged-scheme registration
 * MUST happen before app.whenReady() — the caller in src/main/index.ts wires
 * that up via registerAv5VideoPrivilege() at module load time.
 */
export function registerAv5VideoHandler(): void {
  protocol.handle('av5video', async (request) => {
    const parsed = parseAv5VideoUrl(request.url)
    if (!parsed) return statusResponse(400, 'Bad video URL')
    const target = await resolveProtocolPath(parsed.scriptId, parsed.sectionId, parsed.ext)
    if (!target) return statusResponse(404, 'Video not found')
    try {
      const data = await fs.readFile(target)
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': String(data.byteLength),
          'Cache-Control': 'no-store'
        }
      })
    } catch {
      return statusResponse(500, 'Could not read video')
    }
  })
}

/**
 * Mark av5video:// as a standard, secure scheme that supports streaming. MUST
 * be called before app.whenReady() (Electron requirement).
 */
export function registerAv5VideoPrivilege(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'av5video',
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
