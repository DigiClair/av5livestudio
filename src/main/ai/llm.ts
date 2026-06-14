import { readSecretValue } from '../keychain'
import { getSettings } from '../storage'
import type { AppLanguage, LlmTestResult, Product, SectionType } from '../../../types'
import { buildScriptPrompt } from './prompts/scriptPrompt'

/**
 * OpenAgentic LLM wrapper (Context/01 §4, Context/04 §6).
 *
 * This is the ONLY place that calls OpenAgentic. The API key is read from the
 * Keychain here in main and is NEVER returned to the renderer or logged. The
 * baseUrl and model come from settings.json (non-secret, configurable), so we
 * can point at the real OpenAgentic endpoint without code changes.
 *
 * Request shape (OpenAI-compatible chat completions):
 *   POST {baseUrl}/chat/completions
 *   Headers: Authorization: Bearer <key>, Content-Type: application/json
 *   Body: {
 *     model,
 *     messages: [ { role:'system', content }, { role:'user', content } ],
 *     temperature: 0.7,
 *     response_format: { type: 'json_object' }   // ask for JSON output
 *   }
 *   Response: choices[0].message.content holds a JSON string we parse.
 */

const REQUEST_TIMEOUT_MS = 60_000

export interface RawSection {
  type: SectionType
  title: string
  spokenText: string
  visualCue?: string
}

/** A friendly error whose message is safe to show the operator. */
export class LlmError extends Error {}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`
}

async function requireKey(): Promise<string> {
  const key = await readSecretValue('openagentic')
  if (!key) {
    throw new LlmError(
      'OpenAgentic key not set — add it in Settings before generating a script.'
    )
  }
  return key
}

interface ChatResult {
  content: string
}

/** One chat-completions call. Throws LlmError with a friendly reason on failure. */
async function chat(messages: Array<{ role: string; content: string }>): Promise<ChatResult> {
  const settings = await getSettings()
  const key = await requireKey()
  const url = joinUrl(settings.llm.baseUrl, 'chat/completions')

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: settings.llm.model,
        messages,
        temperature: 0.7,
        response_format: { type: 'json_object' }
      }),
      signal: controller.signal
    })
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    throw new LlmError(
      aborted
        ? 'OpenAgentic took too long to respond. Please try again.'
        : 'Could not reach OpenAgentic. Check your internet connection and the LLM base URL in Settings.'
    )
  } finally {
    clearTimeout(timer)
  }

  if (!res.ok) {
    if (res.status === 401) {
      throw new LlmError('OpenAgentic rejected the key. Check it in Settings.')
    }
    if (res.status === 403) {
      throw new LlmError('OpenAgentic denied access (account or plan issue).')
    }
    if (res.status === 404) {
      throw new LlmError('OpenAgentic endpoint or model not found — check the base URL and model in Settings.')
    }
    if (res.status === 429) {
      throw new LlmError('OpenAgentic is rate-limiting right now. Please try again shortly.')
    }
    throw new LlmError(`OpenAgentic returned an error (status ${res.status}). Please try again.`)
  }

  let data: unknown
  try {
    data = await res.json()
  } catch {
    throw new LlmError('OpenAgentic returned an unexpected (non-JSON) response.')
  }

  const content = (data as { choices?: Array<{ message?: { content?: unknown } }> })
    ?.choices?.[0]?.message?.content
  if (typeof content !== 'string' || content.trim().length === 0) {
    throw new LlmError('OpenAgentic returned an empty response.')
  }
  return { content }
}

/** Strip ```json fences if a model wraps its output despite instructions. */
function stripFences(text: string): string {
  const trimmed = text.trim()
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return fenced ? fenced[1].trim() : trimmed
}

function parseSections(content: string): RawSection[] {
  const parsed = JSON.parse(stripFences(content)) as unknown
  const sections = (parsed as { sections?: unknown })?.sections
  if (!Array.isArray(sections)) {
    throw new Error('missing sections array')
  }
  return sections.map((s) => {
    const o = (s ?? {}) as Record<string, unknown>
    return {
      type: o.type as SectionType,
      title: typeof o.title === 'string' ? o.title : '',
      spokenText: typeof o.spokenText === 'string' ? o.spokenText : '',
      visualCue: typeof o.visualCue === 'string' ? o.visualCue : undefined
    }
  })
}

/**
 * Generate script sections for a product. Asks the model for JSON, parses it,
 * and retries once on malformed JSON before failing with a clear message.
 */
export async function generateSections(args: {
  product: Product
  sectionTypes: SectionType[]
  language: AppLanguage
  toneNote?: string
}): Promise<RawSection[]> {
  const prompt = buildScriptPrompt(args)
  const messages = [
    { role: 'system', content: prompt.system },
    { role: 'user', content: prompt.user }
  ]

  let lastErr: unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    const { content } = await chat(
      attempt === 0
        ? messages
        : [
            ...messages,
            {
              role: 'user',
              content: 'Your previous reply was not valid JSON. Reply again with ONLY the JSON object, no markdown.'
            }
          ]
    )
    try {
      const sections = parseSections(content)
      if (sections.length === 0) throw new Error('no sections')
      return sections
    } catch (error) {
      lastErr = error
    }
  }
  throw new LlmError(
    'OpenAgentic returned an unexpected response we could not read. Please try again.'
  )
}

/**
 * Cheap connectivity/credential check (av5.llm.test).
 *
 * Chosen approach: a tiny 1-token chat-completions request ("ping" -> "pong").
 * OpenAgentic exposes no documented free "models"/"account" GET we can rely on,
 * so the smallest real call that proves key + baseUrl + model all work is a
 * 1-token completion. This costs a negligible amount, not a full generation.
 */
export async function testLlm(): Promise<LlmTestResult> {
  try {
    await requireKey()
  } catch (error) {
    return { ok: false, reason: (error as Error).message }
  }
  try {
    const settings = await getSettings()
    const key = await readSecretValue('openagentic')
    const url = joinUrl(settings.llm.baseUrl, 'chat/completions')
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 20_000)
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: settings.llm.model,
          messages: [{ role: 'user', content: 'ping' }],
          max_tokens: 1
        }),
        signal: controller.signal
      })
      if (res.status === 401) return { ok: false, reason: 'OpenAgentic rejected the key. Check it in Settings.' }
      if (res.status === 403) return { ok: false, reason: 'OpenAgentic denied access (account or plan issue).' }
      if (res.status === 404)
        return { ok: false, reason: 'Endpoint or model not found — check base URL and model in Settings.' }
      if (res.status === 429) return { ok: false, reason: 'OpenAgentic is rate-limiting. Try again shortly.' }
      if (!res.ok) return { ok: false, reason: `OpenAgentic error (status ${res.status}).` }
      return { ok: true, note: `Connected to OpenAgentic (model ${settings.llm.model}).` }
    } finally {
      clearTimeout(timer)
    }
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    return {
      ok: false,
      reason: aborted
        ? 'OpenAgentic took too long to respond.'
        : 'Could not reach OpenAgentic. Check your connection and the LLM base URL in Settings.'
    }
  }
}
