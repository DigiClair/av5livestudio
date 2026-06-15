import { testConnection as wavespeedKeyTest } from '../wavespeed/controller'
import type { VoiceTestResult } from '../../../types'

/**
 * WaveSpeed TTS wrapper (Phase 1.4A).
 *
 * STATUS: stubbed for v1. The aggregator hosts multiple TTS models with
 * different request shapes; we don't want to guess one and corrupt audio. The
 * read-only key probe (Phase 1.1A) is reused for the connection test, but
 * actual synthesis throws a friendly error directing the operator at
 * ElevenLabs. Wiring up a real TTS task is a future sub-phase once the exact
 * model + params are confirmed.
 *
 * TODO(phase 1.4B?): implement wavespeedSynthesize against a confirmed model.
 *   Submit:  POST https://api.wavespeed.ai/api/v3/predictions  (Bearer auth)
 *   Poll:    GET  /predictions/{id}/result  (1s interval, 60s cap)
 */

/** Friendly error whose message is safe to show the operator. */
export class WaveSpeedError extends Error {}

/**
 * Connection probe for the Voice & Audio "Test" button. Reuses the existing
 * Phase 1.1A read-only key check in src/main/wavespeed/controller.ts and
 * normalizes the three-state result down to the VoiceTestResult shape.
 */
export async function wavespeedVoiceTest(): Promise<VoiceTestResult> {
  const r = await wavespeedKeyTest()
  if (r.ok && 'verified' in r && r.verified === true) {
    return { ok: true, note: r.note }
  }
  if (r.ok && 'verified' in r && r.verified === false) {
    // Amber: key saved but couldn't verify. Surface the note as a soft success
    // so the UI shows the message without flagging it red.
    return { ok: true, note: r.note }
  }
  return { ok: false, reason: r.note }
}

export interface WaveSpeedSynthesizeArgs {
  text: string
  voiceId?: string
  model?: string
}

export interface WaveSpeedSynthesizeResult {
  audio: Buffer
  mime: 'audio/mpeg' | 'audio/wav'
  modelId: string
}

/**
 * Stub. Throws a friendly error pointing the operator at ElevenLabs.
 *
 * When the real WaveSpeed TTS task shape is confirmed, replace this with the
 * submit/poll flow described in the file header.
 */
export async function wavespeedSynthesize(
  _args: WaveSpeedSynthesizeArgs
): Promise<WaveSpeedSynthesizeResult> {
  throw new WaveSpeedError(
    'WaveSpeed TTS is not yet wired up — switch to ElevenLabs in Settings (Voice & Audio) for now.'
  )
}
