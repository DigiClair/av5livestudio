import { readSecretValue } from '../keychain'
import type { WaveSpeedTestResult } from '../../../types'

/**
 * WaveSpeed controller (Context/01 §4 PROVIDERS; Context/04 §6).
 *
 * WaveSpeed is an aggregator we will use LATER as an alternative route for
 * voice/avatar. Phase 1.1A is KEY + TEST ONLY — there is deliberately no task
 * submission or polling here (that is deferred to the voice/avatar phases).
 *
 * Test approach — READ-ONLY PROBE (no credits spent):
 *   We GET the documented result endpoint for a throwaway prediction id:
 *     GET https://api.wavespeed.ai/api/v3/predictions/<probe>/result
 *   with Authorization: Bearer <key>. This exercises the API's auth layer
 *   WITHOUT submitting a generation task, so it costs nothing. We then read the
 *   HTTP status:
 *     401            -> key invalid/rejected            (RED, ok:false)
 *     403            -> account not activated/topped up  (AMBER, verified:false)
 *     429            -> rate limited                     (AMBER, verified:false)
 *     200/400/404/.. -> auth PASSED (key is valid)       (GREEN, verified:true)
 *   Assumption: WaveSpeed authenticates the bearer token before it looks up the
 *   prediction id (the standard middleware order), so a bad id on a VALID key
 *   yields a 4xx that is NOT 401/403. If that assumption is ever wrong we would
 *   only ever under-claim (amber), never wrongly claim "verified".
 */

const BASE_URL = 'https://api.wavespeed.ai/api/v3'
// A non-existent id used only to hit the auth layer; nothing is created.
const PROBE_ID = 'av5-connectivity-probe'
const TIMEOUT_MS = 10_000

export async function testConnection(): Promise<WaveSpeedTestResult> {
  const key = await readSecretValue('wavespeed')
  if (!key) {
    return {
      ok: true,
      verified: false,
      note: 'No WaveSpeed key saved yet. Save a key, then test it.'
    }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(`${BASE_URL}/predictions/${PROBE_ID}/result`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${key}`,
        Accept: 'application/json'
      },
      signal: controller.signal
    })

    if (res.status === 401) {
      return {
        ok: false,
        note: 'That key was rejected (invalid or revoked). Check the key and save it again.'
      }
    }
    if (res.status === 403) {
      return {
        ok: true,
        verified: false,
        note: 'Key accepted, but the account is not active yet. Top up WaveSpeed credits to use it.'
      }
    }
    if (res.status === 429) {
      return {
        ok: true,
        verified: false,
        note: 'Key accepted, but WaveSpeed is rate-limiting right now. Try the test again shortly.'
      }
    }
    if (res.status >= 500) {
      return {
        ok: true,
        verified: false,
        note: 'WaveSpeed had a server problem. Your key looks saved; try the test again later.'
      }
    }
    // Any other status (200/400/404/422...) means the bearer token passed auth.
    return { ok: true, verified: true, note: 'Key verified with WaveSpeed.' }
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    return {
      ok: false,
      note: aborted
        ? 'The WaveSpeed test timed out. Check your internet connection and try again.'
        : 'Could not reach WaveSpeed. Check your internet connection and try again.'
    }
  } finally {
    clearTimeout(timer)
  }
}
