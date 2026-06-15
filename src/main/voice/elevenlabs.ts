import { readSecretValue } from '../keychain'
import type { ElevenLabsVoiceEntry, VoiceTestResult } from '../../../types'

/**
 * ElevenLabs TTS wrapper (Phase 1.4A — Context/01 §4 voice provider).
 *
 * ElevenLabs is the ACTIVE voice provider after Phase 1.4A. This is the ONLY
 * place that calls ElevenLabs. The API key is read from the Keychain here in
 * main and is NEVER returned to the renderer or logged.
 *
 * Endpoints (https://elevenlabs.io/docs):
 *   POST /v1/text-to-speech/{voice_id}    -> raw audio bytes (MP3 default)
 *   GET  /v1/voices                       -> { voices: [...] }
 *   GET  /v1/user                         -> subscription info (used as the
 *                                             read-only key probe)
 *
 * Auth header: `xi-api-key: <key>`
 */

const BASE_URL = 'https://api.elevenlabs.io'
const TEST_TIMEOUT_MS = 15_000
const LIST_TIMEOUT_MS = 20_000
const SYNTH_TIMEOUT_MS = 60_000
const DEFAULT_MODEL = 'eleven_multilingual_v2'

/** Friendly error whose message is safe to show the operator. */
export class ElevenLabsError extends Error {}

async function requireKey(): Promise<string> {
  const key = await readSecretValue('elevenlabs')
  if (!key) {
    throw new ElevenLabsError(
      'ElevenLabs key not set — add it in Settings (Voice & Audio) before generating audio.'
    )
  }
  return key
}

/* ------------------------------- Test probe ------------------------------ */

/**
 * Read-only connection probe (Settings "Test connection"). Hits /v1/user which
 * returns subscription info; no synthesis happens, no characters are spent.
 */
export async function elevenlabsTest(): Promise<VoiceTestResult> {
  let key: string
  try {
    key = await requireKey()
  } catch (error) {
    return { ok: false, reason: (error as Error).message }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TEST_TIMEOUT_MS)
  try {
    const res = await fetch(`${BASE_URL}/v1/user`, {
      method: 'GET',
      headers: { 'xi-api-key': key, Accept: 'application/json' },
      signal: controller.signal
    })

    if (res.status === 401) {
      return { ok: false, reason: 'ElevenLabs rejected the key. Check it in Settings.' }
    }
    if (res.status === 403) {
      return { ok: false, reason: 'ElevenLabs denied access (account or plan issue).' }
    }
    if (res.status === 429) {
      return { ok: false, reason: 'ElevenLabs is rate-limiting right now. Try again shortly.' }
    }
    if (!res.ok) {
      return {
        ok: false,
        reason: `ElevenLabs returned an unexpected status (${res.status}).`
      }
    }

    // Try to enrich the success message with character quota info if present.
    let note = 'Connected to ElevenLabs.'
    try {
      const data = (await res.json()) as {
        subscription?: { character_count?: number; character_limit?: number; tier?: string }
      }
      const sub = data?.subscription
      if (sub && typeof sub.character_count === 'number' && typeof sub.character_limit === 'number') {
        const used = sub.character_count
        const limit = sub.character_limit
        const remaining = Math.max(0, limit - used)
        const tier = sub.tier ? ` (${sub.tier})` : ''
        note = `Connected to ElevenLabs${tier}. ${remaining.toLocaleString()} of ${limit.toLocaleString()} characters left.`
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
        ? 'ElevenLabs took too long to respond.'
        : 'Could not reach ElevenLabs. Check your internet connection.'
    }
  } finally {
    clearTimeout(timer)
  }
}

/* -------------------------------- Voices -------------------------------- */

interface ElevenLabsVoiceRaw {
  voice_id?: unknown
  name?: unknown
  labels?: Record<string, unknown> | null
  fine_tuning?: { language?: unknown } | null
  verified_languages?: unknown
}

/** Pull the best language tag we can from the API's loose schema. */
function extractLanguage(v: ElevenLabsVoiceRaw): string | undefined {
  // Some voices expose verified_languages as an array of { language, ... }.
  if (Array.isArray(v.verified_languages) && v.verified_languages.length > 0) {
    const codes = v.verified_languages
      .map((entry) => {
        if (entry && typeof entry === 'object') {
          const e = entry as Record<string, unknown>
          if (typeof e.language === 'string') return e.language
          if (typeof e.locale === 'string') return e.locale
        }
        return null
      })
      .filter((s): s is string => typeof s === 'string' && s.length > 0)
    if (codes.length > 0) return codes.join(',')
  }
  if (v.fine_tuning && typeof v.fine_tuning.language === 'string') {
    return v.fine_tuning.language
  }
  if (v.labels && typeof v.labels === 'object') {
    const lang = v.labels.language
    const accent = v.labels.accent
    if (typeof lang === 'string' && lang.length > 0) return lang
    if (typeof accent === 'string' && accent.length > 0) return accent
  }
  return undefined
}

/** Heuristic: does this voice plausibly speak the given script language? */
export function voiceSupportsLanguage(language: string | undefined, scriptLang: 'en' | 'ms'): boolean | null {
  if (!language) return null
  const norm = language.toLowerCase()
  if (scriptLang === 'ms') {
    // Malay or Indonesian (close), or generic 'multi' tags.
    return /\b(ms|malay|melayu|id|indonesian|bahasa|multi(lingual)?)\b/.test(norm)
  }
  // 'en' — accept English variants and multilingual.
  return /\b(en|english|us|uk|gb|au|multi(lingual)?)\b/.test(norm)
}

let cachedVoices: ElevenLabsVoiceEntry[] | null = null

export function clearVoiceCache(): void {
  cachedVoices = null
}

/**
 * Fetch the operator's available ElevenLabs voices and return a simplified,
 * sorted list (Malay/Indonesian-capable voices float to the top).
 *
 * Cached in-memory for the session; pass `forceRefresh: true` to re-fetch.
 */
export async function elevenlabsListVoices(opts?: {
  forceRefresh?: boolean
}): Promise<ElevenLabsVoiceEntry[]> {
  if (!opts?.forceRefresh && cachedVoices) return cachedVoices

  const key = await requireKey()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), LIST_TIMEOUT_MS)
  try {
    const res = await fetch(`${BASE_URL}/v1/voices`, {
      method: 'GET',
      headers: { 'xi-api-key': key, Accept: 'application/json' },
      signal: controller.signal
    })
    if (res.status === 401) {
      throw new ElevenLabsError('ElevenLabs rejected the key. Check it in Settings.')
    }
    if (!res.ok) {
      throw new ElevenLabsError(`ElevenLabs returned an error (status ${res.status}).`)
    }
    const data = (await res.json()) as { voices?: ElevenLabsVoiceRaw[] }
    const raw = Array.isArray(data?.voices) ? data.voices : []
    const simplified: ElevenLabsVoiceEntry[] = raw
      .filter((v): v is ElevenLabsVoiceRaw => Boolean(v) && typeof v === 'object')
      .filter((v) => typeof v.voice_id === 'string' && typeof v.name === 'string')
      .map((v) => ({
        voiceId: v.voice_id as string,
        name: v.name as string,
        language: extractLanguage(v)
      }))

    // Sort: Malay-capable first, then Indonesian, then English/multi, then rest.
    simplified.sort((a, b) => {
      const score = (lang: string | undefined): number => {
        if (!lang) return 4
        const n = lang.toLowerCase()
        if (/\b(ms|malay|melayu)\b/.test(n)) return 0
        if (/\b(id|indonesian|bahasa)\b/.test(n)) return 1
        if (/\b(multi|multilingual)\b/.test(n)) return 2
        return 3
      }
      const sa = score(a.language)
      const sb = score(b.language)
      if (sa !== sb) return sa - sb
      return a.name.localeCompare(b.name)
    })

    cachedVoices = simplified
    return simplified
  } catch (error) {
    if (error instanceof ElevenLabsError) throw error
    const aborted = error instanceof Error && error.name === 'AbortError'
    throw new ElevenLabsError(
      aborted
        ? 'ElevenLabs took too long to return the voice list.'
        : 'Could not reach ElevenLabs. Check your internet connection.'
    )
  } finally {
    clearTimeout(timer)
  }
}

/* ------------------------------- Synthesize ------------------------------ */

export interface ElevenLabsSynthesizeArgs {
  text: string
  voiceId: string
  modelId?: string
}

export interface ElevenLabsSynthesizeResult {
  audio: Buffer
  mime: 'audio/mpeg'
  modelId: string
}

export async function elevenlabsSynthesize(
  args: ElevenLabsSynthesizeArgs
): Promise<ElevenLabsSynthesizeResult> {
  const text = (args.text ?? '').trim()
  if (text.length === 0) {
    throw new ElevenLabsError(
      'There is nothing to speak in that section yet — add some text first.'
    )
  }
  const voiceId = (args.voiceId ?? '').trim()
  if (voiceId.length === 0) {
    throw new ElevenLabsError(
      'No ElevenLabs voice selected — pick one in Settings (Voice & Audio).'
    )
  }
  const modelId = (args.modelId ?? '').trim() || DEFAULT_MODEL
  const key = await requireKey()

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), SYNTH_TIMEOUT_MS)

  let res: Response
  try {
    res = await fetch(`${BASE_URL}/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: 'POST',
      headers: {
        'xi-api-key': key,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg'
      },
      body: JSON.stringify({
        text,
        model_id: modelId,
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
          style: 0.0,
          use_speaker_boost: true
        }
      }),
      signal: controller.signal
    })
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    throw new ElevenLabsError(
      aborted
        ? 'ElevenLabs took too long to generate the audio. Please try again.'
        : 'Could not reach ElevenLabs. Check your internet connection.'
    )
  } finally {
    clearTimeout(timer)
  }

  if (!res.ok) {
    if (res.status === 401) {
      throw new ElevenLabsError('ElevenLabs rejected the key. Check it in Settings.')
    }
    if (res.status === 403) {
      throw new ElevenLabsError('ElevenLabs denied access (account or plan issue).')
    }
    if (res.status === 404) {
      throw new ElevenLabsError(
        'That ElevenLabs voice no longer exists. Pick a different voice in Settings.'
      )
    }
    if (res.status === 422) {
      // ElevenLabs returns 422 with a JSON detail payload for invalid params.
      let detail = ''
      try {
        const data = (await res.json()) as { detail?: { message?: string } }
        if (data?.detail?.message) detail = `: ${data.detail.message}`
      } catch {
        /* fall through */
      }
      throw new ElevenLabsError(`ElevenLabs rejected the request${detail}.`)
    }
    if (res.status === 429) {
      throw new ElevenLabsError(
        'ElevenLabs is rate-limiting right now. Please try again shortly.'
      )
    }
    if (res.status >= 500) {
      throw new ElevenLabsError(
        `ElevenLabs had a server error (status ${res.status}). Please try again.`
      )
    }
    throw new ElevenLabsError(`ElevenLabs returned an error (status ${res.status}).`)
  }

  let audio: Buffer
  try {
    const arr = await res.arrayBuffer()
    audio = Buffer.from(arr)
  } catch {
    throw new ElevenLabsError('ElevenLabs returned audio data we could not read.')
  }
  if (audio.length === 0) {
    throw new ElevenLabsError('ElevenLabs returned an empty audio buffer.')
  }
  return { audio, mime: 'audio/mpeg', modelId }
}
