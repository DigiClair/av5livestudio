import { OBSWebSocket } from 'obs-websocket-js'
import { EventEmitter } from 'events'
import { getSettings } from '../storage'
import { readSecretValue } from '../keychain'

/**
 * Persistent OBS WebSocket connection manager.
 *
 * Phase 1.1 introduced a one-shot connection test (controller.ts). Phase 1.6
 * needs a long-lived connection that remains open during the Studio session
 * so scene building, preview polling, and virtual-camera control all share
 * one socket.
 *
 * The connection lives entirely in the main process. The renderer only sees
 * the studio session state via IPC — never touches obs-websocket-js directly.
 *
 * Emits:
 *   'connected'     — socket opened successfully
 *   'disconnected'  — socket closed (intentional or unexpected)
 *   'connectionError' — friendly connection error (also passed to console.error)
 */

const MAX_RECONNECT_ATTEMPTS = 3
const RECONNECT_DELAY_MS = 2000
const CONNECT_TIMEOUT_MS = 5000

function buildWsUrl(host: string, port: number): string {
  return `ws://${host}:${port}`
}

function friendlyObsReason(error: unknown): string {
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

class ObsConnectionManager extends EventEmitter {
  private obs: OBSWebSocket | null = null
  private isConnecting = false
  private wasDisconnectedIntentionally = false
  private reconnectAttempts = 0

  async connect(): Promise<void> {
    if (this.obs && this.isConnected()) return
    if (this.isConnecting) return

    this.isConnecting = true
    this.wasDisconnectedIntentionally = false
    this.reconnectAttempts = 0

    try {
      await Promise.race([
        this.openSocket(),
        new Promise<void>((_resolve, reject) => {
          setTimeout(() => {
            reject(new Error('OBS connection timed out.'))
          }, CONNECT_TIMEOUT_MS)
        })
      ])
      this.emit('connected')
    } catch (error) {
      this.isConnecting = false
      this.wasDisconnectedIntentionally = true
      this.reconnectAttempts = MAX_RECONNECT_ATTEMPTS
      this.emitConnectionError(error)
      throw error
    }
  }

  private async openSocket(): Promise<void> {
    const settings = await getSettings()
    const { host, port } = settings.obs
    const password = await readSecretValue('obsPassword')

    const socket = new OBSWebSocket()

    socket.on('ConnectionClosed', () => {
      const hadActiveConnection = this.obs === socket
      this.obs = null
      if (!this.wasDisconnectedIntentionally && hadActiveConnection && !this.isConnecting) {
        this.handleUnexpectedDisconnect()
      } else {
        this.isConnecting = false
        if (hadActiveConnection || this.wasDisconnectedIntentionally) {
          this.emit('disconnected')
        }
      }
    })

    socket.on('ConnectionError', (error) => {
      this.obs = null
      this.isConnecting = false
      this.emitConnectionError(error)
    })

    await socket.connect(buildWsUrl(host, port), password ?? undefined, {
      rpcVersion: 1
    })

    this.obs = socket
    this.isConnecting = false
  }

  private handleUnexpectedDisconnect(): void {
    this.emit('disconnected')
    if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      this.emitConnectionError(new Error('OBS disconnected unexpectedly and could not reconnect.'))
      return
    }
    this.reconnectAttempts += 1
    setTimeout(() => {
      if (!this.wasDisconnectedIntentionally && !this.isConnected()) {
        this.openSocket()
          .then(() => {
            this.emit('connected')
          })
          .catch((error) => {
            this.emitConnectionError(error)
          })
      }
    }, RECONNECT_DELAY_MS)
  }

  private emitConnectionError(error: unknown): void {
    const friendly = friendlyObsReason(error)
    console.error('[OBS connection]', friendly)
    if (this.listenerCount('connectionError') > 0) {
      this.emit('connectionError', new Error(friendly))
    }
  }

  async disconnect(): Promise<void> {
    this.wasDisconnectedIntentionally = true
    this.reconnectAttempts = MAX_RECONNECT_ATTEMPTS
    if (this.obs) {
      try {
        await this.obs.disconnect()
      } catch {
        // Already disconnected / never connected.
      }
      this.obs = null
    }
    this.isConnecting = false
    this.emit('disconnected')
  }

  isConnected(): boolean {
    return this.obs !== null && this.obs.identified === true
  }

  getObs(): OBSWebSocket {
    if (!this.obs || !this.isConnected()) {
      throw new Error('OBS is not connected. Connect first or check OBS is running.')
    }
    return this.obs
  }
}

export const obsConnection = new ObsConnectionManager()
export { friendlyObsReason }
