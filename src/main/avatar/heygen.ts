import { randomUUID } from 'crypto'
import { readSecretValue } from '../keychain'
import { normalizeAvatarType } from './pricing'
import type {
  AvatarAspectRatio,
  AvatarEngine,
  AvatarResolution,
  AvatarTestResult,
  AvatarType,
  HeyGenAvatarEntry
} from '../../../types'

/**
 * HeyGen wrapper (Phase 1.5 — Context/01 §4 avatar provider).
 *
 * This is the ONLY place that calls HeyGen. The API key is read from the
 * Keychain in main and is NEVER returned to the renderer or logged. All
 * outbound requests go through `heygenAuthHeaders()` so a future migration
 * to OAuth ("Authorization: Bearer …") is a one-line change.
 *
 * Flow used by the avatar service (per build prompt):
 *   1. heygenUploadAudio(mp3Buffer)   -> { assetId }               (POST /v3/assets, multipart)
 *   2. heygenCreateVideo({...})       -> { video_id }              (POST /v3/videos)
 *   3. poll heygenGetVideo(video_id)  every 5s, max 10 minutes      (GET  /v3/videos/{id})
 *   4. heygenDownloadVideo(video_url) -> Buffer                    (GET  signed URL)
 *
 * Errors flow through HeyGenError with friendly messages — the renderer
 * surfaces .message verbatim.
 */

const BASE_URL = 'https://api.heygen.com'
const TEST_TIMEOUT_MS = 15_000
const LIST_TIMEOUT_MS = 20_000
const UPLOAD_TIMEOUT_MS = 60_000
const SUBMIT_TIMEOUT_MS = 30_000
const POLL_TIMEOUT_MS = 15_000
const DOWNLOAD_TIMEOUT_MS = 120_000
const POLL_INTERVAL_MS = 5_000
const POLL_MAX_MS = 10 * 60 * 1000 // 10 minutes
const MAX_AUDIO_BYTES = 32 * 1024 * 1024 // 32 MB per HeyGen /v3/assets
const MAX_AUDIO_SECONDS = 600 // 10 minutes per HeyGen avatar input
const MAX_VIDEO_BYTES = 200 * 1024 * 1024 // 200 MB sanity cap on download
const AVATAR_LIST_HARD_CAP = 100 // cap so the picker stays manageable

/** Friendly error whose message is safe to show the operator. */
export class HeyGenError extends Error {}

/**
 * Auth header builder. Future-friendly: when an OAuth path lands, swap the
 * X-Api-Key line for `Authorization: Bearer …` here and the rest of the
 * wrapper remains unchanged.
 */
async function heygenAuthHeaders(): Promise<Record<string, string>> {
  const key = await readSecretValue('heygen')
  if (!key) {
    throw new HeyGenError(
      'HeyGen key not set — add it in Settings (API Keys) before generating avatars.'
    )
  }
  return { 'X-Api-Key': key }
}

/* ------------------------------- Test probe ------------------------------ */

interface HeyGenUserMeData {
  billing_type?: string
  wallet?: { remaining_quota_usd?: number; remaining_quota?: number }
  subscription?: { plan_name?: string; remaining_quota?: number }
  usage_based?: { remaining_quota?: number }
}

/**
 * Read-only key/account probe (Settings "Test connection"). Hits /v1/user/me
 * (HeyGen's documented quick-verification endpoint). On 401 we treat the key
 * as invalid; on 200 we surface billing_type and any remaining-quota field
 * we can pull cleanly.
 *
 * Phase 1.5 reports "I used /v1/user/me" — see report. /v3/users/me is also
 * an option but /v1/user/me is the example HeyGen ships in their doc.
 */
export async function heygenTest(): Promise<AvatarTestResult> {
  let headers: Record<string, string>
  try {
    headers = await heygenAuthHeaders()
  } catch (error) {
    return { ok: false, reason: (error as Error).message }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TEST_TIMEOUT_MS)
  try {
    const res = await fetch(`${BASE_URL}/v1/user/me`, {
      method: 'GET',
      headers: { ...headers, Accept: 'application/json' },
      signal: controller.signal
    })

    if (res.status === 401) {
      return { ok: false, reason: 'HeyGen rejected the key. Check it in Settings.' }
    }
    if (res.status === 403) {
      return { ok: false, reason: 'HeyGen denied access (account or plan issue).' }
    }
    if (res.status === 429) {
      return { ok: false, reason: 'HeyGen is rate-limiting right now. Try again shortly.' }
    }
    if (!res.ok) {
      return {
        ok: false,
        reason: `HeyGen returned an unexpected status (${res.status}).`
      }
    }

    let note = 'Connected to HeyGen.'
    try {
      const body = (await res.json()) as { code?: number; data?: HeyGenUserMeData }
      const data = body?.data
      if (data) {
        const billing = data.billing_type ? ` (${data.billing_type})` : ''
        // Best-effort: surface a remaining-quota number if any is exposed.
        const remaining =
          data.wallet?.remaining_quota_usd ??
          data.wallet?.remaining_quota ??
          data.subscription?.remaining_quota ??
          data.usage_based?.remaining_quota
        if (typeof remaining === 'number' && Number.isFinite(remaining)) {
          note = `Connected to HeyGen${billing}. Remaining quota: ${remaining.toLocaleString()}.`
        } else {
          note = `Connected to HeyGen${billing}.`
        }
      }
    } catch {
      /* Optional enrichment; silent on parse failure. */
    }
    return { ok: true, note }
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    return {
      ok: false,
      reason: aborted
        ? 'HeyGen took too long to respond.'
        : 'Could not reach HeyGen. Check your internet connection.'
    }
  } finally {
    clearTimeout(timer)
  }
}

/* -------------------------------- Avatars -------------------------------- */

interface HeyGenAvatarRaw {
  avatar_id?: unknown
  id?: unknown
  name?: unknown
  avatar_type?: unknown
  gender?: unknown
  preview_image_url?: unknown
  preview_image?: unknown
  image_url?: unknown
  default_voice_id?: unknown
  type?: unknown
  status?: unknown
  consent_status?: unknown
  supported_api_engines?: unknown
}

interface HeyGenAvatarsListResponse {
  data?: {
    avatars?: HeyGenAvatarRaw[]
    next_token?: string | null
    has_more?: boolean
  }
}

interface HeyGenProviderErrorBody {
  message?: unknown
  detail?: unknown
  code?: unknown
  error?: {
    code?: unknown
    message?: unknown
  }
}

function heygenErrorDetail(body: HeyGenProviderErrorBody): string {
  const candidates = [
    body.message,
    body.detail,
    body.error?.message,
    body.error?.code,
    body.code
  ]
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim()
    }
    if (typeof candidate === 'number' && Number.isFinite(candidate)) {
      return String(candidate)
    }
  }
  return ''
}

function isAvatarVEngineName(value: string): boolean {
  const normalized = value.toLowerCase().replace(/[_-]+/g, ' ').trim()
  return normalized === 'avatar v' || normalized === 'avatarv'
}

function supportsAvatarVEngine(raw: unknown): boolean {
  const entries = Array.isArray(raw) ? raw : [raw]
  return entries.some((entry) => {
    if (typeof entry === 'string') return isAvatarVEngineName(entry)
    if (!entry || typeof entry !== 'object') return false
    return Object.values(entry as Record<string, unknown>).some(
      (value) => typeof value === 'string' && isAvatarVEngineName(value)
    )
  })
}

function pickString(...candidates: unknown[]): string | undefined {
  for (const c of candidates) {
    if (typeof c === 'string' && c.length > 0) return c
  }
  return undefined
}

function rawToEntry(raw: HeyGenAvatarRaw, ownership: 'public' | 'private'): HeyGenAvatarEntry | null {
  const id = pickString(raw.avatar_id, raw.id)
  const name = pickString(raw.name)
  if (!id || !name) return null

  // status filter — only show completed + consent-approved avatars in the picker.
  const status = pickString(raw.status)
  const consent = pickString(raw.consent_status)
  if (status && status.toLowerCase() !== 'completed') return null
  if (consent && consent.toLowerCase() !== 'approved') return null

  const gender = pickString(raw.gender)
  const previewImageUrl = pickString(raw.preview_image_url, raw.preview_image, raw.image_url)
  const defaultVoiceId = pickString(raw.default_voice_id)
  const avatarType: AvatarType = normalizeAvatarType(raw.avatar_type ?? raw.type)

  // Eligibility check at LIST time when supported_api_engines is on the row
  // (avoids a per-look round trip — see report A5).
  let supportsAvatarV: boolean | undefined
  if (Array.isArray(raw.supported_api_engines)) {
    supportsAvatarV = supportsAvatarVEngine(raw.supported_api_engines)
  }

  return {
    avatarId: id,
    name,
    gender,
    previewImageUrl,
    ownership,
    defaultVoiceId,
    supportsAvatarV,
    avatarType
  }
}

async function fetchAvatarsPage(
  ownership: 'public' | 'private',
  nextToken: string | null
): Promise<{ avatars: HeyGenAvatarRaw[]; nextToken: string | null; hasMore: boolean }> {
  const headers = await heygenAuthHeaders()
  const params = new URLSearchParams()
  params.set('limit', '50')
  params.set('ownership', ownership)
  if (nextToken) params.set('token', nextToken)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), LIST_TIMEOUT_MS)
  try {
    const res = await fetch(`${BASE_URL}/v3/avatars/looks?${params.toString()}`, {
      method: 'GET',
      headers: { ...headers, Accept: 'application/json' },
      signal: controller.signal
    })
    if (res.status === 401) {
      throw new HeyGenError('HeyGen rejected the key. Check it in Settings.')
    }
    if (!res.ok) {
      throw new HeyGenError(`HeyGen returned an error (status ${res.status}).`)
    }
    const body = (await res.json()) as Record<string, unknown>
    // HeyGen /v3/avatars/looks returns data as a top-level array, not data.avatars.
    // Handle both shapes defensively.
    const dataField = body?.data
    const avatars: HeyGenAvatarRaw[] = Array.isArray(dataField)
      ? dataField
      : Array.isArray((dataField as Record<string, unknown>)?.avatars)
        ? ((dataField as Record<string, unknown>).avatars as HeyGenAvatarRaw[])
        : []
    const next =
      (typeof body?.next_token === 'string' ? body.next_token : null) ??
      (typeof (dataField as Record<string, unknown>)?.next_token === 'string'
        ? ((dataField as Record<string, unknown>).next_token as string)
        : null)
    const hasMore =
      body?.has_more === true ||
      (dataField as Record<string, unknown>)?.has_more === true
    return { avatars, nextToken: next, hasMore }
  } catch (error) {
    if (error instanceof HeyGenError) throw error
    const aborted = error instanceof Error && error.name === 'AbortError'
    throw new HeyGenError(
      aborted
        ? 'HeyGen took too long to return the avatar list.'
        : 'Could not reach HeyGen. Check your internet connection.'
    )
  } finally {
    clearTimeout(timer)
  }
}

let cachedAvatars: HeyGenAvatarEntry[] | null = null

export function clearAvatarCache(): void {
  cachedAvatars = null
}

interface HeyGenAvatarLookResult {
  avatarId: string
  avatarType: AvatarType
  supportsAvatarV: boolean
}

async function heygenGetAvatarLook(avatarId: string): Promise<HeyGenAvatarLookResult> {
  const cleanId = avatarId.trim()
  if (cleanId.length === 0) {
    throw new HeyGenError('Pick a HeyGen avatar in Settings (Avatar group) first.')
  }

  const headers = await heygenAuthHeaders()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), LIST_TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(`${BASE_URL}/v3/avatars/looks/${encodeURIComponent(cleanId)}`, {
      method: 'GET',
      headers: { ...headers, Accept: 'application/json' },
      signal: controller.signal
    })
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    throw new HeyGenError(
      aborted
        ? 'HeyGen took too long to check the selected avatar.'
        : 'Could not reach HeyGen while checking the selected avatar.'
    )
  } finally {
    clearTimeout(timer)
  }

  if (!res.ok) {
    let detailBody: HeyGenProviderErrorBody = {}
    try {
      detailBody = (await res.json()) as HeyGenProviderErrorBody
    } catch {
      /* fall through */
    }
    const detail = heygenErrorDetail(detailBody)
    if (res.status === 401) {
      throw new HeyGenError('HeyGen rejected the key. Check it in Settings.')
    }
    if (res.status === 404) {
      throw new HeyGenError(
        `HeyGen could not find the selected avatar look (${cleanId}). Refresh avatars in Settings, choose one again, then retry.`
      )
    }
    if (res.status === 429) {
      throw new HeyGenError('HeyGen is rate-limiting right now. Try again shortly.')
    }
    throw new HeyGenError(
      `HeyGen could not check the selected avatar (status ${res.status})${detail ? `: ${detail}` : ''}.`
    )
  }

  let body: { data?: HeyGenAvatarRaw }
  try {
    body = (await res.json()) as { data?: HeyGenAvatarRaw }
  } catch {
    throw new HeyGenError('HeyGen returned an unexpected response while checking the avatar.')
  }
  const raw = body?.data
  const id = raw ? pickString(raw.id, raw.avatar_id) : undefined
  if (!raw || !id) {
    throw new HeyGenError('HeyGen returned an incomplete avatar record. Refresh avatars and retry.')
  }
  const engines = Array.isArray(raw.supported_api_engines)
    ? raw.supported_api_engines
    : []
  return {
    avatarId: id,
    avatarType: normalizeAvatarType(raw.avatar_type ?? raw.type),
    supportsAvatarV: supportsAvatarVEngine(engines)
  }
}

/**
 * Fetch the operator's available HeyGen avatars. Two passes (private, then
 * public), follow `next_token` until exhausted or the hard cap is hit.
 *
 * Cached in-memory for the session; pass `forceRefresh: true` to re-fetch.
 */
export async function heygenListAvatars(opts?: {
  forceRefresh?: boolean
}): Promise<HeyGenAvatarEntry[]> {
  if (!opts?.forceRefresh && cachedAvatars) return cachedAvatars

  const out: HeyGenAvatarEntry[] = []
  for (const ownership of ['private', 'public'] as const) {
    let token: string | null = null
    while (out.length < AVATAR_LIST_HARD_CAP) {
      const { avatars, nextToken, hasMore } = await fetchAvatarsPage(ownership, token)
      for (const raw of avatars) {
        const entry = rawToEntry(raw, ownership)
        if (entry) {
          out.push(entry)
          if (out.length >= AVATAR_LIST_HARD_CAP) break
        }
      }
      if (!hasMore || !nextToken) break
      token = nextToken
    }
  }

  cachedAvatars = out
  return out
}

/* ------------------------------ Asset upload ----------------------------- */

export interface HeyGenAssetUploadResult {
  assetId: string
}

/**
 * Upload an audio buffer to HeyGen's /v3/assets endpoint using the documented
 * multipart `file` field. Response shape: { data: { asset_id, ... } }.
 */
export async function heygenUploadAudio(
  audioBuffer: Buffer,
  mime: 'audio/mpeg' | 'audio/wav',
  opts?: { durationSeconds?: number }
): Promise<HeyGenAssetUploadResult> {
  if (!Buffer.isBuffer(audioBuffer) || audioBuffer.length === 0) {
    throw new HeyGenError('No audio to upload — generate the section voice first.')
  }
  if (audioBuffer.length > MAX_AUDIO_BYTES) {
    throw new HeyGenError(
      'Audio is too large to upload (>32 MB). Re-generate the section voice or shorten the script.'
    )
  }
  if (
    typeof opts?.durationSeconds === 'number' &&
    opts.durationSeconds > MAX_AUDIO_SECONDS
  ) {
    throw new HeyGenError(
      'That section is longer than 10 minutes — split it into smaller pieces.'
    )
  }

  const headers = await heygenAuthHeaders()
  const extension = mime === 'audio/wav' ? 'wav' : 'mp3'
  const audioBytes = new Uint8Array(audioBuffer.length)
  audioBytes.set(audioBuffer)
  const formData = new FormData()
  formData.append('file', new Blob([audioBytes], { type: mime }), `section-audio.${extension}`)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(`${BASE_URL}/v3/assets`, {
      method: 'POST',
      headers: {
        ...headers,
        Accept: 'application/json'
      },
      body: formData,
      signal: controller.signal
    })
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    throw new HeyGenError(
      aborted
        ? 'HeyGen took too long to accept the audio upload.'
        : 'Could not reach HeyGen. Check your internet connection.'
    )
  } finally {
    clearTimeout(timer)
  }

  if (!res.ok) {
    if (res.status === 401) {
      throw new HeyGenError('HeyGen rejected the key. Check it in Settings.')
    }
    if (res.status === 403) {
      throw new HeyGenError('HeyGen denied access (account or plan issue).')
    }
    if (res.status === 413) {
      throw new HeyGenError('HeyGen says the audio is too large. Shorten the section.')
    }
    if (res.status === 429) {
      throw new HeyGenError('HeyGen is rate-limiting right now. Please try again shortly.')
    }
    let detail = ''
    try {
      const body = (await res.json()) as HeyGenProviderErrorBody
      detail = heygenErrorDetail(body)
    } catch {
      /* fall through */
    }
    throw new HeyGenError(
      `HeyGen rejected the audio upload (status ${res.status})${detail ? `: ${detail}` : ''}.`
    )
  }

  let body: { data?: { asset_id?: string; id?: string } }
  try {
    body = (await res.json()) as { data?: { asset_id?: string; id?: string } }
  } catch {
    throw new HeyGenError('HeyGen returned an unexpected response to the upload.')
  }
  const assetId = body?.data?.asset_id ?? body?.data?.id
  if (typeof assetId !== 'string' || assetId.length === 0) {
    throw new HeyGenError('HeyGen accepted the upload but did not return an asset id.')
  }
  return { assetId }
}

/* ------------------------------ Create video ----------------------------- */

export interface HeyGenCreateVideoArgs {
  avatarId: string
  audioAssetId: string
  aspectRatio: AvatarAspectRatio
  resolution: AvatarResolution
  useAvatarV?: boolean
  title?: string
}

export interface HeyGenCreateVideoResult {
  videoId: string
}

interface HeyGenCreateVideoBody {
  type: 'avatar'
  avatar_id: string
  audio_asset_id: string
  aspect_ratio: AvatarAspectRatio
  resolution: AvatarResolution
  output_format: 'mp4'
  title?: string
  engine?: { type: 'avatar_v' }
}

/**
 * Submit a render job. We omit `engine` for Avatar IV (the v3 default per the
 * docs — safer than sending an explicit `avatar_iv`) and include
 * `engine: { type: 'avatar_v' }` only when the caller asked for it. An
 * Idempotency-Key header lets a retry within 24h replay the original response.
 *
 * On 400 with an engine error, we DON'T retry here — the caller (orchestrator)
 * does the retry-with-IV decision so it can record `engineUsed: 'avatar_iv'`
 * on the section manifest.
 */
export async function heygenCreateVideo(
  args: HeyGenCreateVideoArgs
): Promise<HeyGenCreateVideoResult> {
  const headers = await heygenAuthHeaders()
  const body: HeyGenCreateVideoBody = {
    type: 'avatar',
    avatar_id: args.avatarId,
    audio_asset_id: args.audioAssetId,
    aspect_ratio: args.aspectRatio,
    resolution: args.resolution,
    output_format: 'mp4'
  }
  if (args.title && args.title.trim().length > 0) body.title = args.title.trim()
  if (args.useAvatarV) body.engine = { type: 'avatar_v' }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), SUBMIT_TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(`${BASE_URL}/v3/videos`, {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Idempotency-Key': randomUUID()
      },
      body: JSON.stringify(body),
      signal: controller.signal
    })
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    throw new HeyGenError(
      aborted
        ? 'HeyGen took too long to accept the render job.'
        : 'Could not reach HeyGen. Check your internet connection.'
    )
  } finally {
    clearTimeout(timer)
  }

  if (!res.ok) {
    let detailBody: HeyGenProviderErrorBody = {}
    try {
      detailBody = (await res.json()) as HeyGenProviderErrorBody
    } catch {
      /* fall through */
    }
    const detail = heygenErrorDetail(detailBody)
    if (res.status === 400) {
      // Engine-eligibility hint: caller can interpret + retry with Avatar IV.
      const lower = (detail ?? '').toLowerCase()
      if (
        args.useAvatarV &&
        (lower.includes('engine') || lower.includes('avatar_v') || lower.includes('avatar v'))
      ) {
        throw new HeyGenAvatarVUnsupportedError(
          'This avatar does not support Avatar V. Falling back to Avatar IV.'
        )
      }
      throw new HeyGenError(`HeyGen rejected the render request${detail ? `: ${detail}` : ''}.`)
    }
    if (res.status === 401) {
      throw new HeyGenError('HeyGen rejected the key. Check it in Settings.')
    }
    if (res.status === 404) {
      throw new HeyGenError(
        `HeyGen returned 404 from POST /v3/videos after the avatar look was validated${detail ? `: ${detail}` : ''}. Check that this API key has v3 Video Generation access in the HeyGen dashboard.`
      )
    }
    if (res.status === 402 || res.status === 403) {
      const wallet =
        typeof detailBody.code === 'string' && /credit|wallet|quota/i.test(detailBody.code)
      if (wallet) {
        throw new HeyGenError(
          'HeyGen wallet is empty. Top up at https://app.heygen.com to continue.'
        )
      }
      throw new HeyGenError('HeyGen denied access (account or plan issue).')
    }
    if (res.status === 429) {
      throw new HeyGenError(
        'HeyGen is rate-limiting (too many concurrent jobs). Try again in a moment.'
      )
    }
    throw new HeyGenError(
      `HeyGen returned an error (status ${res.status})${detail ? `: ${detail}` : ''}.`
    )
  }

  let body2: { data?: { video_id?: string } }
  try {
    body2 = (await res.json()) as { data?: { video_id?: string } }
  } catch {
    throw new HeyGenError('HeyGen returned an unexpected response to the render submit.')
  }
  const videoId = body2?.data?.video_id
  if (typeof videoId !== 'string' || videoId.length === 0) {
    throw new HeyGenError('HeyGen accepted the job but did not return a video id.')
  }
  return { videoId }
}

/** Sub-class so the orchestrator can detect "fall back to Avatar IV" cleanly. */
export class HeyGenAvatarVUnsupportedError extends HeyGenError {}

/* -------------------------------- Get video ------------------------------ */

export interface HeyGenGetVideoResult {
  videoId: string
  status: 'pending' | 'completed' | 'failed'
  videoUrl?: string
  thumbnailUrl?: string
  durationSeconds?: number
  failureMessage?: string
}

interface HeyGenGetVideoBody {
  data?: {
    id?: string
    video_url?: string
    thumbnail_url?: string
    duration?: number
    completed_at?: string | number | null
    failure_code?: string
    failure_message?: string
    status?: string
  }
}

export async function heygenGetVideo(videoId: string): Promise<HeyGenGetVideoResult> {
  const headers = await heygenAuthHeaders()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), POLL_TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(`${BASE_URL}/v3/videos/${encodeURIComponent(videoId)}`, {
      method: 'GET',
      headers: { ...headers, Accept: 'application/json' },
      signal: controller.signal
    })
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    throw new HeyGenError(
      aborted
        ? 'HeyGen took too long while we were polling for the render.'
        : 'Could not reach HeyGen while polling. Check your internet connection.'
    )
  } finally {
    clearTimeout(timer)
  }

  if (!res.ok) {
    if (res.status === 401) {
      throw new HeyGenError('HeyGen rejected the key. Check it in Settings.')
    }
    if (res.status === 404) {
      throw new HeyGenError('HeyGen lost track of that render job. Try generating again.')
    }
    if (res.status === 429) {
      throw new HeyGenError('HeyGen is rate-limiting. Try again in a moment.')
    }
    throw new HeyGenError(`HeyGen returned an error while polling (status ${res.status}).`)
  }

  let body: HeyGenGetVideoBody
  try {
    body = (await res.json()) as HeyGenGetVideoBody
  } catch {
    throw new HeyGenError('HeyGen returned an unexpected response while polling.')
  }
  const data = body?.data ?? {}
  const failureCode = typeof data.failure_code === 'string' ? data.failure_code : undefined
  const failureMessage =
    typeof data.failure_message === 'string' ? data.failure_message : undefined
  const url = typeof data.video_url === 'string' ? data.video_url : undefined
  const completed = data.completed_at != null && data.completed_at !== ''
  const status = typeof data.status === 'string' ? data.status.toLowerCase() : undefined
  const thumbnail = typeof data.thumbnail_url === 'string' ? data.thumbnail_url : undefined
  const duration = typeof data.duration === 'number' ? data.duration : undefined

  if (status === 'failed' || failureCode || failureMessage) {
    return {
      videoId,
      status: 'failed',
      failureMessage: failureMessage ?? failureCode ?? 'HeyGen reported the render failed.'
    }
  }
  if (url && (status === 'completed' || completed)) {
    return {
      videoId,
      status: 'completed',
      videoUrl: url,
      thumbnailUrl: thumbnail,
      durationSeconds: duration
    }
  }
  return { videoId, status: 'pending', durationSeconds: duration }
}

/* -------------------------------- Download ------------------------------- */

/**
 * Download a rendered MP4. The URL is signed by HeyGen (no auth header).
 * Streams to a Buffer with a 200 MB sanity cap to avoid runaway downloads.
 */
export async function heygenDownloadVideo(videoUrl: string): Promise<Buffer> {
  if (typeof videoUrl !== 'string' || videoUrl.length === 0) {
    throw new HeyGenError('HeyGen did not return a video URL to download.')
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(videoUrl, { method: 'GET', signal: controller.signal })
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    throw new HeyGenError(
      aborted
        ? 'HeyGen took too long to deliver the video.'
        : 'Could not download the video. Check your internet connection.'
    )
  } finally {
    clearTimeout(timer)
  }
  if (!res.ok) {
    throw new HeyGenError(`HeyGen download failed (status ${res.status}).`)
  }
  const lenHeader = res.headers.get('content-length')
  if (lenHeader) {
    const len = Number(lenHeader)
    if (Number.isFinite(len) && len > MAX_VIDEO_BYTES) {
      throw new HeyGenError('That video is unexpectedly large (>200 MB).')
    }
  }
  const arr = await res.arrayBuffer()
  if (arr.byteLength > MAX_VIDEO_BYTES) {
    throw new HeyGenError('That video is unexpectedly large (>200 MB).')
  }
  return Buffer.from(arr)
}

/* ------------------------------ Orchestration ---------------------------- */

export type HeyGenProgressPhase = 'uploading' | 'submitted' | 'rendering' | 'downloading'

export interface HeyGenGenerateArgs {
  avatarId: string
  useAvatarV: boolean
  audioBuffer: Buffer
  audioMime: 'audio/mpeg' | 'audio/wav'
  audioDurationSeconds?: number
  aspectRatio: AvatarAspectRatio
  resolution: AvatarResolution
  title?: string
  /** Optional progress callback used by the IPC progress events. */
  onProgress?: (phase: HeyGenProgressPhase, elapsedSeconds: number) => void
}

export interface HeyGenGenerateResult {
  videoBuffer: Buffer
  mime: 'video/mp4'
  durationMs?: number
  heygenVideoId: string
  heygenAssetId: string
  engineUsed: AvatarEngine
}

/**
 * End-to-end orchestration helper. Uploads the audio, submits the render
 * (with optional Avatar V), polls until complete (or 10-min timeout),
 * downloads the MP4. On a 400 "engine not supported" we retry ONCE with
 * useAvatarV: false so the section still ships.
 */
export async function heygenGenerateAvatarVideo(
  args: HeyGenGenerateArgs
): Promise<HeyGenGenerateResult> {
  const start = Date.now()
  const elapsed = (): number => Math.round((Date.now() - start) / 1000)

  args.onProgress?.('uploading', elapsed())
  const look = await heygenGetAvatarLook(args.avatarId)
  const useAvatarV = args.useAvatarV && look.supportsAvatarV
  const upload = await heygenUploadAudio(args.audioBuffer, args.audioMime, {
    durationSeconds: args.audioDurationSeconds
  })

  // Submit (with one fallback retry on Avatar V engine rejection).
  let videoId: string
  let engineUsed: AvatarEngine
  try {
    args.onProgress?.('submitted', elapsed())
    const submit = await heygenCreateVideo({
      avatarId: args.avatarId,
      audioAssetId: upload.assetId,
      aspectRatio: args.aspectRatio,
      resolution: args.resolution,
      useAvatarV,
      title: args.title
    })
    videoId = submit.videoId
    engineUsed = useAvatarV ? 'avatar_v' : 'avatar_iv'
  } catch (error) {
    if (error instanceof HeyGenAvatarVUnsupportedError) {
      // One-shot retry with Avatar IV — record the actual engine used.
      args.onProgress?.('submitted', elapsed())
      const submit = await heygenCreateVideo({
        avatarId: args.avatarId,
        audioAssetId: upload.assetId,
        aspectRatio: args.aspectRatio,
        resolution: args.resolution,
        useAvatarV: false,
        title: args.title
      })
      videoId = submit.videoId
      engineUsed = 'avatar_iv'
    } else {
      throw error
    }
  }

  // Poll until complete or 10-minute cap.
  let videoUrl: string | undefined
  let durationSeconds: number | undefined
  const pollDeadline = Date.now() + POLL_MAX_MS
  // Brief initial wait so we don't immediately race the submit.
  await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS))
  // eslint-disable-next-line no-constant-condition
  while (true) {
    args.onProgress?.('rendering', elapsed())
    const status = await heygenGetVideo(videoId)
    if (status.status === 'completed' && status.videoUrl) {
      videoUrl = status.videoUrl
      durationSeconds = status.durationSeconds
      break
    }
    if (status.status === 'failed') {
      throw new HeyGenError(status.failureMessage ?? 'HeyGen reported the render failed.')
    }
    if (Date.now() > pollDeadline) {
      throw new HeyGenError(
        'HeyGen took too long to render this section. Try again, or split the section into smaller pieces.'
      )
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS))
  }

  args.onProgress?.('downloading', elapsed())
  const videoBuffer = await heygenDownloadVideo(videoUrl)

  return {
    videoBuffer,
    mime: 'video/mp4',
    durationMs:
      typeof durationSeconds === 'number' ? Math.round(durationSeconds * 1000) : undefined,
    heygenVideoId: videoId,
    heygenAssetId: upload.assetId,
    engineUsed
  }
}
