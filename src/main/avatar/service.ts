import { promises as fs } from 'fs'
import type {
  AvatarGenerateAllEntry,
  AvatarGenerateAllResult,
  AvatarGenerateResult,
  AvatarTestResult,
  AvatarVideoSource,
  HeyGenAvatarEntry,
  Script,
  ScriptCostEstimate,
  ScriptSection,
  SectionAvatar
} from '../../../types'
import { getScript, saveScript, recomputeAggregateStatus } from '../storage/scripts'
import { getSettings } from '../storage'
import {
  deleteSectionVideo,
  videoFilePath,
  writeSectionVideo
} from '../storage/video'
import { audioFilePath } from '../storage/audio'
import {
  HeyGenError,
  clearAvatarCache,
  heygenGenerateAvatarVideo,
  heygenListAvatars,
  heygenTest,
  type HeyGenProgressPhase
} from './heygen'
import {
  approximateSecondsFromMp3Bytes,
  estimateScriptCost,
  estimateSectionCost
} from './pricing'

/**
 * Avatar service (Phase 1.5 — Context/04 §4 + §5).
 *
 * Glues the HeyGen wrapper, video storage, and script storage together.
 * Mirrors src/main/voice/service.ts. Errors out of here are friendly — the
 * renderer surfaces the message as-is.
 */

/** Subscribe to per-section progress phases (used by IPC progress events). */
export type AvatarProgressListener = (event: {
  scriptId: string
  sectionId: string
  phase: HeyGenProgressPhase
  elapsedSeconds: number
}) => void

const progressListeners = new Set<AvatarProgressListener>()

export function onAvatarProgress(listener: AvatarProgressListener): () => void {
  progressListeners.add(listener)
  return () => {
    progressListeners.delete(listener)
  }
}

function emitProgress(event: Parameters<AvatarProgressListener>[0]): void {
  for (const l of progressListeners) {
    try {
      l(event)
    } catch {
      /* listener errors must not derail generation */
    }
  }
}

function defaultSectionAvatar(): SectionAvatar {
  return {
    status: 'none',
    provider: 'heygen',
    avatarId: '',
    avatarName: '',
    aspectRatio: '9:16',
    resolution: '1080p',
    engineUsed: null,
    path: null,
    heygenVideoId: null,
    heygenAssetId: null,
    durationMs: null,
    generatedAt: null,
    error: null
  }
}

async function loadScriptOrThrow(scriptId: string): Promise<Script> {
  if (typeof scriptId !== 'string' || scriptId.length === 0) {
    throw new Error('Invalid script id.')
  }
  const script = await getScript(scriptId)
  if (!script) throw new Error('That script no longer exists.')
  return script
}

function findSection(script: Script, sectionId: string): ScriptSection {
  const section = script.sections.find((s) => s.id === sectionId)
  if (!section) throw new Error('That section is no longer in the script.')
  return section
}

async function persist(script: Script): Promise<Script> {
  const recomputed = recomputeAggregateStatus(script)
  return saveScript(recomputed)
}

/* --------------------------------- Probe --------------------------------- */

export async function testAvatarProvider(): Promise<AvatarTestResult> {
  return heygenTest()
}

/* -------------------------------- Avatars -------------------------------- */

export async function listAvatars(): Promise<{
  ok: boolean
  avatars: HeyGenAvatarEntry[]
  reason?: string
}> {
  try {
    const avatars = await heygenListAvatars({ forceRefresh: true })
    return { ok: true, avatars }
  } catch (error) {
    const reason =
      error instanceof HeyGenError ? error.message : 'Could not fetch avatars from HeyGen.'
    return { ok: false, avatars: [], reason }
  }
}

export function clearAvatarsCache(): void {
  clearAvatarCache()
}

/* --------------------------------- Estimate ------------------------------ */

/** Compute the duration we hand to the cost estimator. */
async function durationFromManifestOrFile(
  scriptId: string,
  section: ScriptSection
): Promise<{ seconds: number; approximate: boolean }> {
  const ms = section.voice?.durationMs
  if (typeof ms === 'number' && Number.isFinite(ms) && ms > 0) {
    return { seconds: ms / 1000, approximate: false }
  }
  // Fall back to MP3 byte count (approximate).
  const found = await audioFilePath(scriptId, section.id)
  if (found) {
    try {
      const stat = await fs.stat(found.path)
      return {
        seconds: approximateSecondsFromMp3Bytes(stat.size),
        approximate: true
      }
    } catch {
      /* fall through to zero */
    }
  }
  return { seconds: 0, approximate: true }
}

export async function estimateForScript(args: {
  scriptId: string
  sectionId?: string
}): Promise<ScriptCostEstimate> {
  const script = await loadScriptOrThrow(args.scriptId)
  const settings = await getSettings()
  const resolution = settings.avatar.heygen.resolution
  const avatarType = settings.avatar.heygen.avatarType ?? 'unknown'

  const targetSections = args.sectionId
    ? script.sections.filter((s) => s.id === args.sectionId)
    : script.sections

  const sections: ScriptCostEstimate['sections'] = []
  const skipped: ScriptCostEstimate['skipped'] = []
  let totalUsd = 0
  let hasApproximations = false

  for (const section of targetSections) {
    if (section.voice?.status !== 'ready') {
      skipped.push({
        sectionId: section.id,
        reason: 'Voice not ready — generate the section voice first.'
      })
      continue
    }
    const { seconds, approximate } = await durationFromManifestOrFile(args.scriptId, section)
    const estimate = estimateSectionCost({
      avatarType,
      resolution,
      durationSeconds: seconds,
      durationApproximate: approximate
    })
    sections.push({ sectionId: section.id, estimate })
    totalUsd += estimate.totalUsd
    if (estimate.confidence === 'approximate') hasApproximations = true
  }

  // Round once at the end so individual rounding doesn't drift.
  totalUsd = +totalUsd.toFixed(2)

  // Hand the same shape estimateScriptCost would build — but with our actual
  // per-section breakdown so the renderer doesn't recompute per-second rates.
  void estimateScriptCost // referenced for parity with the report; not invoked
  return { sections, totalUsd, hasApproximations, skipped }
}

/* -------------------------------- Generate ------------------------------- */

async function readAudioBuffer(scriptId: string, sectionId: string): Promise<{
  buffer: Buffer
  mime: 'audio/mpeg' | 'audio/wav'
  durationSeconds?: number
}> {
  const found = await audioFilePath(scriptId, sectionId)
  if (!found) {
    throw new Error('Voice audio is missing. Generate the section voice first.')
  }
  const buffer = await fs.readFile(found.path)
  const mime: 'audio/mpeg' | 'audio/wav' = found.ext === 'wav' ? 'audio/wav' : 'audio/mpeg'
  return { buffer, mime }
}

export async function generateAvatarForSection(args: {
  scriptId: string
  sectionId: string
}): Promise<AvatarGenerateResult> {
  const script = await loadScriptOrThrow(args.scriptId)
  const section = findSection(script, args.sectionId)
  const settings = await getSettings()
  const heygenSettings = settings.avatar.heygen

  if (!heygenSettings.avatarId || heygenSettings.avatarId.trim().length === 0) {
    throw new Error('Pick a HeyGen avatar in Settings (Avatar group) first.')
  }
  if (section.voice?.status !== 'ready') {
    throw new Error('Generate voice for this section first.')
  }

  // Load audio. (Done before marking 'uploading' so a missing file fails fast.)
  const audio = await readAudioBuffer(args.scriptId, args.sectionId)
  if (typeof section.voice.durationMs === 'number') {
    audio.durationSeconds = section.voice.durationMs / 1000
  }

  // Mark uploading + persist.
  const baseManifest: SectionAvatar = {
    ...defaultSectionAvatar(),
    avatarId: heygenSettings.avatarId,
    avatarName: heygenSettings.avatarName,
    aspectRatio: heygenSettings.aspectRatio,
    resolution: heygenSettings.resolution,
    status: 'uploading'
  }
  const startingSections = script.sections.map((s) =>
    s.id === args.sectionId ? { ...s, avatar: baseManifest } : s
  )
  await persist({ ...script, sections: startingSections })

  try {
    const result = await heygenGenerateAvatarVideo({
      avatarId: heygenSettings.avatarId,
      useAvatarV: heygenSettings.preferAvatarV,
      audioBuffer: audio.buffer,
      audioMime: audio.mime,
      audioDurationSeconds: audio.durationSeconds,
      aspectRatio: heygenSettings.aspectRatio,
      resolution: heygenSettings.resolution,
      title: `AV5LiveStudio - ${script.name} - ${section.type}`,
      onProgress: (phase, elapsedSeconds) => {
        emitProgress({
          scriptId: args.scriptId,
          sectionId: args.sectionId,
          phase,
          elapsedSeconds
        })
        // Mirror the phase onto the persisted manifest for crash visibility.
        // (Best-effort — we don't await; the next persist() will overwrite.)
        void (async () => {
          try {
            const fresh = await getScript(args.scriptId)
            if (!fresh) return
            const target = fresh.sections.find((s) => s.id === args.sectionId)
            if (!target) return
            const phaseToStatus: Record<HeyGenProgressPhase, SectionAvatar['status']> = {
              uploading: 'uploading',
              submitted: 'rendering',
              rendering: 'rendering',
              downloading: 'downloading'
            }
            const next: SectionAvatar = {
              ...target.avatar,
              status: phaseToStatus[phase]
            }
            const updated = fresh.sections.map((s) =>
              s.id === args.sectionId ? { ...s, avatar: next } : s
            )
            await persist({ ...fresh, sections: updated })
          } catch {
            /* swallow — progress mirroring is best-effort */
          }
        })()
      }
    })

    const target = await writeSectionVideo(args.scriptId, args.sectionId, result.videoBuffer)

    const ready: SectionAvatar = {
      status: 'ready',
      provider: 'heygen',
      avatarId: heygenSettings.avatarId,
      avatarName: heygenSettings.avatarName,
      aspectRatio: heygenSettings.aspectRatio,
      resolution: heygenSettings.resolution,
      engineUsed: result.engineUsed,
      path: target,
      heygenVideoId: result.heygenVideoId,
      heygenAssetId: result.heygenAssetId,
      durationMs: result.durationMs ?? null,
      generatedAt: new Date().toISOString(),
      error: null
    }
    const fresh = (await getScript(args.scriptId)) ?? script
    const updated = fresh.sections.map((s) =>
      s.id === args.sectionId ? { ...s, avatar: ready } : s
    )
    const saved = await persist({ ...fresh, sections: updated })
    const finalManifest = saved.sections.find((s) => s.id === args.sectionId)?.avatar ?? ready
    return { ok: true, sectionAvatar: finalManifest }
  } catch (error) {
    const message =
      error instanceof HeyGenError
        ? error.message
        : error instanceof Error
          ? error.message
          : 'Could not generate the avatar video. Please try again.'
    const errored: SectionAvatar = {
      ...baseManifest,
      status: 'error',
      error: message
    }
    const fresh = (await getScript(args.scriptId)) ?? script
    const updated = fresh.sections.map((s) =>
      s.id === args.sectionId ? { ...s, avatar: errored } : s
    )
    const saved = await persist({ ...fresh, sections: updated })
    const finalManifest = saved.sections.find((s) => s.id === args.sectionId)?.avatar ?? errored
    return { ok: false, sectionAvatar: finalManifest, message }
  }
}

export async function generateAvatarForAll(args: {
  scriptId: string
}): Promise<AvatarGenerateAllResult> {
  const script = await loadScriptOrThrow(args.scriptId)
  const results: AvatarGenerateAllEntry[] = []
  for (const section of script.sections) {
    if (section.voice?.status !== 'ready') {
      results.push({
        sectionId: section.id,
        ok: false,
        message: 'Skipped — generate voice for this section first.'
      })
      continue
    }
    try {
      const r = await generateAvatarForSection({
        scriptId: args.scriptId,
        sectionId: section.id
      })
      results.push({ sectionId: section.id, ok: r.ok, message: r.message })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error.'
      results.push({ sectionId: section.id, ok: false, message })
    }
  }
  return { results }
}

export async function clearAvatarForSection(args: {
  scriptId: string
  sectionId: string
}): Promise<AvatarGenerateResult> {
  const script = await loadScriptOrThrow(args.scriptId)
  findSection(script, args.sectionId)
  await deleteSectionVideo(args.scriptId, args.sectionId)
  const reset = defaultSectionAvatar()
  const updated = script.sections.map((s) =>
    s.id === args.sectionId ? { ...s, avatar: reset } : s
  )
  await persist({ ...script, sections: updated })
  return { ok: true, sectionAvatar: reset }
}

/**
 * Resolve a renderer-safe URL for a section's saved video. The renderer feeds
 * this into a standard <video src=...> element; the av5video:// custom
 * protocol (registered in src/main/index.ts) streams the file from userData.
 */
export async function resolveVideoSource(args: {
  scriptId: string
  sectionId: string
}): Promise<AvatarVideoSource> {
  const found = await videoFilePath(args.scriptId, args.sectionId)
  if (!found) return { url: null, format: null }
  return {
    url: `av5video://${args.scriptId}/${args.sectionId}.${found.ext}`,
    format: found.ext
  }
}
