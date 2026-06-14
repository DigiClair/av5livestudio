import type { Script, ScriptGenerateParams, SectionType } from '../../../types'
import { getProduct } from '../storage/products'
import { saveScript } from '../storage/scripts'
import { generateSections, LlmError } from './llm'
import { defaultSectionTitle } from './prompts/scriptPrompt'

/**
 * Script generation flow (Phase 1.3).
 *
 * Loads the product, builds the claim-safe prompt, calls OpenAgentic, then saves
 * a 'generated' script. Renderer never touches any of this directly — it goes
 * through the av5:scripts:generate IPC channel.
 */

const VALID_SECTION_TYPES: readonly SectionType[] = [
  'welcome',
  'intro',
  'benefit',
  'proof',
  'objection',
  'faq',
  'offer',
  'cta',
  'transition',
  'closing'
]

export async function generateScript(params: ScriptGenerateParams): Promise<Script> {
  if (!params || typeof params !== 'object') {
    throw new LlmError('Invalid generation request.')
  }
  const productId = typeof params.productId === 'string' ? params.productId : ''
  const language = params.language === 'ms' ? 'ms' : 'en'
  const toneNote = typeof params.toneNote === 'string' ? params.toneNote : undefined

  // Keep only valid section types, in the order requested; default if empty.
  const requested = Array.isArray(params.sectionTypes) ? params.sectionTypes : []
  const sectionTypes = requested.filter((t): t is SectionType =>
    VALID_SECTION_TYPES.includes(t as SectionType)
  )
  if (sectionTypes.length === 0) {
    throw new LlmError('Choose at least one section to generate.')
  }

  const product = await getProduct(productId)
  if (!product) {
    throw new LlmError('That product could not be found. Pick a product first.')
  }

  // Call OpenAgentic (this throws a friendly LlmError on any failure).
  const raw = await generateSections({ product, sectionTypes, language, toneNote })

  // Map the model output back onto the requested order. Prefer a returned
  // section of the matching type; fall back to position so we never drop one.
  const usedIndexes = new Set<number>()
  const sections = sectionTypes.map((type, order) => {
    let match = raw.findIndex((s, i) => !usedIndexes.has(i) && s.type === type)
    if (match === -1) {
      match = raw.findIndex((_, i) => !usedIndexes.has(i))
    }
    const found = match >= 0 ? raw[match] : undefined
    if (match >= 0) usedIndexes.add(match)
    return {
      type,
      title:
        found && found.title.trim().length > 0
          ? found.title.trim()
          : defaultSectionTitle(type, language),
      spokenText: found ? found.spokenText.trim() : '',
      visualCue: found?.visualCue,
      order
    }
  })

  const name = `${product.name} — ${language === 'ms' ? 'Skrip' : 'Script'}`

  return saveScript({
    name,
    productId: product.id,
    language,
    status: 'generated',
    sections
  })
}
