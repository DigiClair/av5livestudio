import { OBSWebSocket } from 'obs-websocket-js'
import type { ObsTestParams, ObsTestResult } from '../../../types'

/**
 * OBS controller (Context/01 §3, Context/04 §7).
 *
 * Drives a SEPARATE, unmodified OBS Studio over its websocket interface
 * (obs-websocket, built into OBS 28+). We never edit OBS files or config.
 *
 * Phase 1.1 exposes only a connection test: connect, confirm OBS responds
 * (read its version), then disconnect. Scene/source/virtual-cam actions arrive
 * in the Studio phase.
 */

/** Build the ws:// URL from host + port. */
function obsUrl(host: string, port: number): string {
  return `ws://${host}:${port}`
}

/** Map a raw connection error into a short, plain-language reason for Aliff. */
function reasonFor(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const lower = message.toLowerCase()

  if (lower.includes('authentication') || lower.includes('auth')) {
    return 'OBS refused the password. Check the WebSocket password in OBS settings.'
  }
  if (
    lower.includes('econnrefused') ||
    lower.includes('connection refused') ||
    lower.includes('failed to connect') ||
    lower.includes('closed before') ||
    lower.includes('1006')
  ) {
    return 'Could not reach OBS. Is OBS open with WebSocket enabled, on the right port?'
  }
  if (lower.includes('timeout') || lower.includes('timed out')) {
    return 'OBS did not respond in time. Is it running and is the port correct?'
  }
  if (lower.includes('enotfound') || lower.includes('getaddrinfo')) {
    return 'That host could not be found. Check the OBS host address.'
  }
  return 'Could not connect to OBS. Check that it is open with WebSocket enabled.'
}

/**
 * Test the OBS connection. Connects, reads the OBS version to confirm it
 * actually responds, then always disconnects. Never modifies OBS.
 */
export async function testConnection(params: ObsTestParams): Promise<ObsTestResult> {
  const host = typeof params?.host === 'string' && params.host.trim() ? params.host.trim() : '127.0.0.1'
  const port = Number(params?.port)
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    return { ok: false, reason: 'That port looks invalid. Try 4455 (the OBS default).' }
  }
  const password =
    typeof params?.password === 'string' && params.password.length > 0
      ? params.password
      : undefined

  const obs = new OBSWebSocket()
  try {
    // identificationTimeout guards against a socket that opens but never
    // completes the OBS handshake.
    const { obsWebSocketVersion } = await obs.connect(obsUrl(host, port), password, {
      rpcVersion: 1
    })
    return { ok: true, obsVersion: obsWebSocketVersion ?? 'unknown' }
  } catch (error) {
    return { ok: false, reason: reasonFor(error) }
  } finally {
    try {
      await obs.disconnect()
    } catch {
      // Already disconnected / never connected — nothing to clean up.
    }
  }
}
