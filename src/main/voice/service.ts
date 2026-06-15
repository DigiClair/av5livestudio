import type {
  ElevenLabsVoiceEntry,
  Script,
  ScriptSection,
  SectionVoice,
  VoiceAudioSource,
  VoiceFormat,
  VoiceGenerateAllEntry,
  VoiceGenerateAllResult,
  VoiceGenerateResult,
  VoiceProvider,
  VoiceTestResult
} from '../../../types'
import { getScript, saveScript, recomputeAggregateStatus } from '../storage/scripts'
import { getSettings } from '../storage'
import {
  audioFilePath,
  deleteSectionAudio,
  writeSectionAudio
} from '../storage/audio'
import {
  ElevenLabsError,
  elevenlabsListVoices,
  elevenlabsSynthesize,
  elevenlabsTest
} from './elevenlabs'
import { WaveSpeedError, wavespeedSynthesize, wavespeedVoiceTest } from './wavespeed'

/**
 * Voice service (Phase 1.4 / 1.4A — Context/04 §4 + §5).
 *
 * Routes per-section audio generation to the configured provider
 * (ElevenLabs or WaveSpeed). The audio storage and av5audio:// protocol are
 * provider-agnostic and unchanged. Errors out of here are friendly — the
 * renderer surfaces the message as-is.
 */

function defaultSectionVoice(provider: VoiceProvider = 'elevenlabs'): SectionVoice {
  return {
    status: 'none',
    provider,
    voice: '',
    model: '',
    format: provider === 'elevenlabs' ? 'mp3' : 'wav',
    path: null,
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
  if (!section) {
    throw new Error('That section is no longer in the script.')
  }
  return section
}

/** Persist a script (and recompute aggregate status from voice statuses). */
async function persist(script: Script): Promise<Script> {
  const recomputed = recomputeAggregateStatus(script)
  return saveScript(recomputed)
}

interface ProviderSynthOutput {
  audio: Buffer
  format: VoiceFormat
  voiceId: string
  modelId: string
}

/** Route to the configured provider; throws on misconfiguration or upstream error. */
async function synthForCurrentProvider(text: string): Promise<ProviderSynthOutput> {
  const settings = await getSettings()
  const provider = settings.voice.provider
  if (provider === 'elevenlabs') {
    const voiceId = settings.voice.elevenlabs.voiceId
    const modelId = settings.voice.elevenlabs.modelId
    const r = await elevenlabsSynthesize({ text, voiceId, modelId })
    return { audio: r.audio, format: 'mp3', voiceId, modelId: r.modelId }
  }
  // 'wavespeed' — currently stubbed; throws WaveSpeedError.
  const r = await wavespeedSynthesize({
    text,
    voiceId: settings.voice.wavespeed.voiceId,
    model: settings.voice.wavespeed.model
  })
  return {
    audio: r.audio,
    format: r.mime === 'audio/wav' ? 'wav' : 'mp3',
    voiceId: settings.voice.wavespeed.voiceId,
    modelId: r.modelId
  }
}

/**
 * Generate one section's audio. Marks the section 'generating' and persists,
 * so a crash mid-flight leaves a useful trail rather than a stale 'ready'.
 */
export async function generateForSection(args: {
  scriptId: string
  sectionId: string
}): Promise<VoiceGenerateResult> {
  const script = await loadScriptOrThrow(args.scriptId)
  const section = findSection(script, args.sectionId)
  const settings = await getSettings()
  const provider: VoiceProvider = settings.voice.provider

  // Mark generating + persist so the UI sees progress on a refetch.
  const generatingSections = script.sections.map((s) =>
    s.id === args.sectionId
      ? { ...s, voice: { ...defaultSectionVoice(provider), status: 'generating' as const } }
      : s
  )
  await persist({ ...script, sections: generatingSections })

  let synth: ProviderSynthOutput
  try {
    synth = await synthForCurrentProvider(section.spokenText)
  } catch (error) {
    const message =
      error instanceof ElevenLabsError || error instanceof WaveSpeedError
        ? error.message
        : 'Could not generate the audio. Please try again.'
    const errored: SectionVoice = {
      ...defaultSectionVoice(provider),
      status: 'error',
      error: message
    }
    const updated = script.sections.map((s) =>
      s.id === args.sectionId ? { ...s, voice: errored } : s
    )
    const saved = await persist({ ...script, sections: updated })
    const final = saved.sections.find((s) => s.id === args.sectionId)?.voice ?? errored
    return { ok: false, sectionVoice: final, message }
  }

  // Write the file, then update + persist with the ready manifest.
  const target = await writeSectionAudio(
    args.scriptId,
    args.sectionId,
    synth.format,
    synth.audio
  )
  const ready: SectionVoice = {
    status: 'ready',
    provider,
    voice: synth.voiceId,
    model: synth.modelId,
    format: synth.format,
    path: target,
    durationMs: null,
    generatedAt: new Date().toISOString(),
    error: null
  }
  const updated = script.sections.map((s) =>
    s.id === args.sectionId ? { ...s, voice: ready } : s
  )
  const saved = await persist({ ...script, sections: updated })
  const final = saved.sections.find((s) => s.id === args.sectionId)?.voice ?? ready
  return { ok: true, sectionVoice: final }
}

/**
 * Generate every section's audio sequentially. Persists after each section,
 * so a mid-run crash keeps successful sections.
 */
export async function generateForAll(args: {
  scriptId: string
}): Promise<VoiceGenerateAllResult> {
  const script = await loadScriptOrThrow(args.scriptId)
  const results: VoiceGenerateAllEntry[] = []
  for (const section of script.sections) {
    try {
      const r = await generateForSection({
        scriptId: args.scriptId,
        sectionId: section.id
      })
      results.push({
        sectionId: section.id,
        ok: r.ok,
        message: r.message
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error.'
      results.push({ sectionId: section.id, ok: false, message })
    }
  }
  return { results }
}

/** Delete one section's audio file and reset its voice manifest. */
export async function clearForSection(args: {
  scriptId: string
  sectionId: string
}): Promise<VoiceGenerateResult> {
  const script = await loadScriptOrThrow(args.scriptId)
  findSection(script, args.sectionId)
  const settings = await getSettings()
  await deleteSectionAudio(args.scriptId, args.sectionId)
  const reset = defaultSectionVoice(settings.voice.provider)
  const updated = script.sections.map((s) =>
    s.id === args.sectionId ? { ...s, voice: reset } : s
  )
  await persist({ ...script, sections: updated })
  return { ok: true, sectionVoice: reset }
}

/**
 * Resolve a renderer-safe URL for a section's saved audio. The renderer feeds
 * this into a standard <audio src=...> element; the av5audio:// custom protocol
 * (registered in src/main/index.ts) streams the file from userData.
 */
export async function resolveAudioSource(args: {
  scriptId: string
  sectionId: string
}): Promise<VoiceAudioSource> {
  const found = await audioFilePath(args.scriptId, args.sectionId)
  if (!found) return { url: null, format: null }
  return {
    url: `av5audio://${args.scriptId}/${args.sectionId}.${found.ext}`,
    format: found.ext
  }
}

/**
 * Provider-aware connection probe (renderer-facing). Reads
 * settings.voice.provider and dispatches to the right wrapper.
 */
export async function testCurrentProvider(): Promise<VoiceTestResult> {
  const settings = await getSettings()
  if (settings.voice.provider === 'wavespeed') {
    return wavespeedVoiceTest()
  }
  return elevenlabsTest()
}

/**
 * Fetch the available ElevenLabs voices. Only valid when ElevenLabs is the
 * active provider (or being configured). Errors are caught and surfaced as
 * a structured shape so the renderer can show a friendly message.
 */
export async function listProviderVoices(): Promise<{
  ok: boolean
  voices: ElevenLabsVoiceEntry[]
  reason?: string
}> {
  const settings = await getSettings()
  if (settings.voice.provider !== 'elevenlabs') {
    return {
      ok: false,
      voices: [],
      reason: 'Voice listing is only available for ElevenLabs.'
    }
  }
  try {
    const voices = await elevenlabsListVoices({ forceRefresh: true })
    return { ok: true, voices }
  } catch (error) {
    const reason =
      error instanceof ElevenLabsError
        ? error.message
        : 'Could not fetch voices from ElevenLabs.'
    return { ok: false, voices: [], reason }
  }
}
