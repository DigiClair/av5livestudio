import type {
  AvatarResolution,
  AvatarType,
  CostEstimate
} from '../../../types'

/**
 * HeyGen avatar cost estimator (Phase 1.5 — Aliff explicitly asked for this).
 *
 * Pure module — no I/O, no Keychain, no fs. Inputs come from the avatar list
 * (avatarType) plus the section's voice manifest (durationMs / mp3 byte count).
 *
 * Per-second rates from HeyGen Self-Serve Pricing (USD, 1080p output):
 *   Photo Avatar:   $0.05  / sec
 *   Digital Twin:   $0.0667 / sec
 *   Studio Avatar:  $0.0667 / sec
 * Unknown type -> use the most-common rate ($0.0667/sec) and FLAG the estimate
 * confidence as 'approximate' so the UI can render it accordingly.
 *
 * 4K output doubles the rate. v1 uses 1080p so we don't ship a 4K branch yet.
 * 720p uses the same per-second rate as 1080p in HeyGen's tier; we keep
 * `resolution` on the estimate so a future tier-aware rate change is a one-
 * file edit.
 */

const RATE_PHOTO_AVATAR_PER_SEC = 0.05
const RATE_DIGITAL_TWIN_PER_SEC = 0.0667
const RATE_STUDIO_AVATAR_PER_SEC = 0.0667
const RATE_UNKNOWN_PER_SEC = 0.0667

function rateFor(avatarType: AvatarType): {
  rate: number
  type: AvatarType
  confidence: 'exact' | 'approximate'
} {
  switch (avatarType) {
    case 'photo_avatar':
      return { rate: RATE_PHOTO_AVATAR_PER_SEC, type: 'photo_avatar', confidence: 'exact' }
    case 'digital_twin':
      return { rate: RATE_DIGITAL_TWIN_PER_SEC, type: 'digital_twin', confidence: 'exact' }
    case 'studio_avatar':
      return { rate: RATE_STUDIO_AVATAR_PER_SEC, type: 'studio_avatar', confidence: 'exact' }
    default:
      return { rate: RATE_UNKNOWN_PER_SEC, type: 'unknown', confidence: 'approximate' }
  }
}

/**
 * Coerce arbitrary type strings from HeyGen's avatar list into our coarse
 * AvatarType. Unknown values fall back to 'unknown' and trigger the
 * approximate-confidence flag in rateFor().
 */
export function normalizeAvatarType(raw: unknown): AvatarType {
  if (typeof raw !== 'string') return 'unknown'
  const t = raw.toLowerCase()
  if (t.includes('photo')) return 'photo_avatar'
  if (t.includes('digital') || t.includes('twin')) return 'digital_twin'
  if (t.includes('studio')) return 'studio_avatar'
  return 'unknown'
}

/**
 * Estimate from MP3 byte count when durationMs is missing. Constant ratio
 * approximating ~128 kbps mono — rough, but useful for a "≈ $X" display.
 *
 *   bits per second  = 128 * 1024 = 131072
 *   bytes per second = 131072 / 8 = 16384
 *   seconds          = bytes / 16384
 */
const BYTES_PER_SECOND_MP3 = 16 * 1024

export function approximateSecondsFromMp3Bytes(bytes: number): number {
  if (!Number.isFinite(bytes) || bytes <= 0) return 0
  return bytes / BYTES_PER_SECOND_MP3
}

export function estimateSectionCost(args: {
  avatarType: AvatarType
  resolution: AvatarResolution
  durationSeconds: number
  /**
   * Set true when durationSeconds was inferred (e.g. from byte count) rather
   * than measured from the audio file. Forces confidence: 'approximate'.
   */
  durationApproximate?: boolean
}): CostEstimate {
  const { rate, type, confidence: rateConfidence } = rateFor(args.avatarType)
  const seconds = Math.max(0, args.durationSeconds)
  const total = +(rate * seconds).toFixed(2)
  const confidence: 'exact' | 'approximate' =
    rateConfidence === 'approximate' || args.durationApproximate ? 'approximate' : 'exact'
  return {
    avatarType: type,
    resolution: args.resolution,
    seconds,
    ratePerSecondUsd: rate,
    totalUsd: total,
    confidence
  }
}

export interface ScriptCostEstimateInput {
  sections: Array<{
    sectionId: string
    avatarType: AvatarType
    durationSeconds: number
    durationApproximate?: boolean
  }>
  resolution: AvatarResolution
  /** Sections to surface as "skipped" (e.g. voice not ready). */
  skipped?: Array<{ sectionId: string; reason: string }>
}

export function estimateScriptCost(input: ScriptCostEstimateInput): {
  sections: Array<{ sectionId: string; estimate: CostEstimate }>
  totalUsd: number
  hasApproximations: boolean
  skipped: Array<{ sectionId: string; reason: string }>
} {
  const rows = input.sections.map((s) => ({
    sectionId: s.sectionId,
    estimate: estimateSectionCost({
      avatarType: s.avatarType,
      resolution: input.resolution,
      durationSeconds: s.durationSeconds,
      durationApproximate: s.durationApproximate
    })
  }))
  const totalUsd = +rows.reduce((sum, r) => sum + r.estimate.totalUsd, 0).toFixed(2)
  const hasApproximations = rows.some((r) => r.estimate.confidence === 'approximate')
  return {
    sections: rows,
    totalUsd,
    hasApproximations,
    skipped: input.skipped ?? []
  }
}

/** Format a USD amount for inline display ("≈ $1.50"). */
export function formatUsd(amount: number): string {
  return `≈ $${amount.toFixed(2)}`
}

/** Pretty avatar-type label for inline display. */
export function avatarTypeLabel(type: AvatarType): string {
  switch (type) {
    case 'photo_avatar':
      return 'Photo Avatar'
    case 'digital_twin':
      return 'Digital Twin'
    case 'studio_avatar':
      return 'Studio Avatar'
    default:
      return 'Avatar'
  }
}
