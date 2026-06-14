import type { AppLanguage, Product, SectionType } from '../../../../types'

/**
 * Script prompt template (Phase 1.3).
 *
 * NOTE ON THE SCRIPT-KNOWLEDGE MODEL: the live system prompt lives HERE, in our
 * own code, so it is fully visible to us and version-controlled. We build it
 * from a product's STRUCTURED fields (never a blank box). Claim safety is baked
 * into systemRules + safetyRules and is non-negotiable — it is what protects the
 * Avenys brand and keeps the copy legally clean.
 *
 * The template is a versioned object so we can evolve the wording without
 * hunting through code; bump `version` when the rules change.
 */

export interface ScriptPromptTemplate {
  id: string
  name: string
  version: number
  language: AppLanguage
  systemRules: string
  sectionGuidance: Record<SectionType, string>
  safetyRules: string
}

/** Human-friendly title per section type, in each language. */
const SECTION_TITLES: Record<AppLanguage, Record<SectionType, string>> = {
  en: {
    welcome: 'Welcome',
    intro: 'Introduction',
    benefit: 'Key Benefits',
    proof: 'Proof & Credibility',
    objection: 'Handling Doubts',
    faq: 'Quick FAQ',
    offer: 'The Offer',
    cta: 'Call to Action',
    transition: 'Transition',
    closing: 'Closing'
  },
  ms: {
    welcome: 'Aluan',
    intro: 'Pengenalan',
    benefit: 'Manfaat Utama',
    proof: 'Bukti & Kredibiliti',
    objection: 'Menangani Keraguan',
    faq: 'Soalan Lazim',
    offer: 'Tawaran',
    cta: 'Ajakan Bertindak',
    transition: 'Peralihan',
    closing: 'Penutup'
  }
}

const SECTION_GUIDANCE: Record<SectionType, string> = {
  welcome: 'Warm, energetic greeting to viewers joining the live; invite them to stay.',
  intro: 'Introduce the product naturally — what it is and who it is for.',
  benefit: 'Translate selling points into vivid, relatable benefits the viewer feels.',
  proof: 'Build trust using only the provided proof points and ingredient highlights.',
  objection: 'Gently address a common hesitation without inventing guarantees.',
  faq: 'Answer one or two likely viewer questions in a quick, spoken way.',
  offer: 'Present the price/promo clearly and make the value feel worth it.',
  cta: 'A clear, friendly nudge to act now (add to cart / tap the link).',
  transition: 'A short bridge line that keeps energy up between segments.',
  closing: 'Thank viewers, recap the value, and end on a warm, on-brand note.'
}

const LANGUAGE_LABEL: Record<AppLanguage, string> = {
  en: 'English',
  ms: 'Bahasa Malaysia'
}

export function getScriptPromptTemplate(language: AppLanguage): ScriptPromptTemplate {
  return {
    id: 'av5.script.skincare',
    name: 'AV5 Skincare Live-Selling Script',
    version: 1,
    language,
    systemRules: [
      'You are an expert live-commerce host script-writer for Avenys, a premium skincare brand.',
      `Write in ${LANGUAGE_LABEL[language]}.`,
      'Voice: warm, natural, spoken-style host language for a TikTok/Shopee/Lazada live — NOT brochure or ad-copy prose.',
      'Tone: premium and quiet-luxury, trust-building, product-first. Confident but never hypey or pushy.',
      'Write words meant to be SPOKEN ALOUD by a host: short sentences, natural rhythm, easy to read on camera.',
      'Use only the structured product facts provided. Do NOT invent ingredients, results, prices, or details that are not given.'
    ].join('\n'),
    sectionGuidance: SECTION_GUIDANCE,
    safetyRules: [
      'CLAIM SAFETY (MANDATORY — this protects the brand and must never be bypassed):',
      '1. You may ONLY make claims that are supported by the product\'s ALLOWED CLAIMS list, plus obvious neutral product facts (e.g. texture, how to use, who it is for).',
      '2. You must NEVER make any claim in the BLOCKED CLAIMS list.',
      '3. You must NEVER make medical, therapeutic, curative, or guaranteed-result claims (e.g. "cures", "treats", "heals", "100% results", "permanent") — even if such a claim is not explicitly listed as blocked.',
      '4. Avoid absolute promises and superlatives that imply guaranteed outcomes.',
      '5. If a DISCLAIMER is provided, weave it in naturally where it fits best (often in proof, offer, or closing).',
      '6. When in doubt, describe how the product is designed to feel or help, rather than promising a result.'
    ].join('\n')
  }
}

/** Render the structured product into a compact, labelled facts block. */
function renderProductFacts(product: Product): string {
  const lines: string[] = []
  const add = (label: string, value?: string): void => {
    if (value && value.trim().length > 0) lines.push(`${label}: ${value.trim()}`)
  }
  const addList = (label: string, items: string[]): void => {
    if (items.length > 0) lines.push(`${label}:\n${items.map((i) => `  - ${i}`).join('\n')}`)
  }

  add('Product name', product.name)
  add('Brand', product.brand)
  add('Short name', product.shortName)
  add('Skin type', product.skinType)
  add('Texture', product.texture)
  add('Routine step', product.routineStep)
  add('Price', product.price)
  add('Promo price', product.promoPrice)
  addList('Selling points', product.sellingPoints)
  addList('Proof points', product.proofPoints)
  addList('Ingredient highlights', product.ingredientHighlights)
  add('How to use', product.howToUse)
  add('Who should use', product.whoShouldUse)
  add('Who should avoid', product.whoShouldAvoid)

  return lines.join('\n')
}

function renderClaimSafety(product: Product): string {
  const allowed =
    product.claimAllowed.length > 0
      ? product.claimAllowed.map((c) => `  - ${c}`).join('\n')
      : '  (none provided — stick to neutral product facts only)'
  const blocked =
    product.claimBlocked.length > 0
      ? product.claimBlocked.map((c) => `  - ${c}`).join('\n')
      : '  (none listed — the general medical/guaranteed-result ban still applies)'
  const disclaimer =
    product.disclaimer && product.disclaimer.trim().length > 0
      ? product.disclaimer.trim()
      : '(none)'

  return [
    'ALLOWED CLAIMS (the only claims you may make, plus neutral product facts):',
    allowed,
    '',
    'BLOCKED CLAIMS (never say these or anything like them):',
    blocked,
    '',
    `DISCLAIMER (weave in naturally where appropriate): ${disclaimer}`
  ].join('\n')
}

export interface BuiltPrompt {
  system: string
  user: string
  templateId: string
  templateVersion: number
}

/** Build the system + user messages for one generation request. */
export function buildScriptPrompt(args: {
  product: Product
  sectionTypes: SectionType[]
  language: AppLanguage
  toneNote?: string
}): BuiltPrompt {
  const { product, sectionTypes, language, toneNote } = args
  const template = getScriptPromptTemplate(language)
  const titles = SECTION_TITLES[language]

  const system = [
    template.systemRules,
    '',
    template.safetyRules,
    '',
    'OUTPUT FORMAT (STRICT):',
    'Return ONLY valid JSON, no markdown, no commentary, in exactly this shape:',
    '{ "sections": [ { "type": "<section type>", "title": "<short title>", "spokenText": "<words to say>", "visualCue": "<optional on-screen note>" } ] }',
    'Produce exactly one object per requested section type, in the order requested.',
    `All "title" and "spokenText" values must be written in ${LANGUAGE_LABEL[language]}.`
  ].join('\n')

  const sectionList = sectionTypes
    .map((t, i) => `  ${i + 1}. ${t} — ${template.sectionGuidance[t]} (suggested title: "${titles[t]}")`)
    .join('\n')

  const user = [
    'Write a live-selling script for this Avenys skincare product.',
    '',
    '=== PRODUCT FACTS ===',
    renderProductFacts(product),
    '',
    '=== CLAIM SAFETY ===',
    renderClaimSafety(product),
    '',
    '=== SECTIONS TO WRITE (in this order) ===',
    sectionList,
    '',
    toneNote && toneNote.trim().length > 0
      ? `=== EXTRA TONE NOTE FROM THE HOST ===\n${toneNote.trim()}\n`
      : '',
    'Remember: spoken-style host language, premium and trustworthy, claim-safe. Return JSON only.'
  ]
    .filter((s) => s.length > 0)
    .join('\n')

  return {
    system,
    user,
    templateId: template.id,
    templateVersion: template.version
  }
}

/** Default section title for a type+language (used when the model omits one). */
export function defaultSectionTitle(type: SectionType, language: AppLanguage): string {
  return SECTION_TITLES[language][type]
}
