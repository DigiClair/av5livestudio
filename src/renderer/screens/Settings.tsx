import { useEffect, useState } from 'react'
import type {
  AppLanguage,
  ApiKeyName,
  AvatarAspectRatio,
  AvatarResolution,
  AvatarTestResult,
  ElevenLabsVoiceEntry,
  HeyGenAvatarEntry,
  LlmTestResult,
  ObsTestResult,
  SecretName,
  SecretStatusMap,
  VoiceProvider,
  VoiceTestResult,
  WaveSpeedTestResult
} from '../../../types'

interface SettingsProps {
  onBack: () => void
}

/**
 * The API Keys section hosts script + avatar + aggregator keys only.
 * ElevenLabs lives in the Voice & Audio group below.
 */
const API_KEYS: ReadonlyArray<{ name: ApiKeyName; label: string; hint: string }> = [
  { name: 'openagentic', label: 'Script LLM', hint: 'OpenAI-compatible (e.g. MiMo, OpenAgentic)' },
  { name: 'heygen', label: 'HeyGen', hint: 'AI avatar' },
  { name: 'wavespeed', label: 'WaveSpeed', hint: 'Aggregator — alternative voice & avatar models' }
]

const EMPTY_STATUS: SecretStatusMap = {
  openagentic: 'unset',
  elevenlabs: 'unset',
  heygen: 'unset',
  wavespeed: 'unset',
  obsPassword: 'unset'
}

/** Models offered in the ElevenLabs picker (mirrors VALID_ELEVENLABS_MODELS). */
const ELEVENLABS_MODELS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'eleven_multilingual_v2', label: 'eleven_multilingual_v2 (recommended; supports Malay)' },
  { id: 'eleven_turbo_v2_5', label: 'eleven_turbo_v2_5 (faster, lower latency)' },
  { id: 'eleven_turbo_v2', label: 'eleven_turbo_v2' },
  { id: 'eleven_monolingual_v1', label: 'eleven_monolingual_v1 (English only)' }
]

function Settings({ onBack }: SettingsProps): JSX.Element {
  const [status, setStatus] = useState<SecretStatusMap>(EMPTY_STATUS)
  const [drafts, setDrafts] = useState<Record<ApiKeyName, string>>({
    openagentic: '',
    elevenlabs: '',
    heygen: '',
    wavespeed: ''
  })
  const [keyBusy, setKeyBusy] = useState<SecretName | null>(null)
  const [keyError, setKeyError] = useState<string | null>(null)

  // Voice & Audio (Phase 1.4A) — non-secret settings.
  const [voiceProvider, setVoiceProvider] = useState<VoiceProvider>('elevenlabs')
  const [elevenVoiceId, setElevenVoiceId] = useState<string>('')
  const [elevenVoiceName, setElevenVoiceName] = useState<string>('')
  const [elevenModelId, setElevenModelId] = useState<string>('eleven_multilingual_v2')
  const [voiceList, setVoiceList] = useState<ElevenLabsVoiceEntry[]>([])
  const [voiceListBusy, setVoiceListBusy] = useState(false)
  const [voiceListError, setVoiceListError] = useState<string | null>(null)
  const [voiceSaved, setVoiceSaved] = useState(false)
  const [voiceBusy, setVoiceBusy] = useState(false)
  const [voiceTesting, setVoiceTesting] = useState(false)
  const [voiceResult, setVoiceResult] = useState<VoiceTestResult | null>(null)

  // Avatar / HeyGen (Phase 1.5) — non-secret settings.
  const [avatarId, setAvatarId] = useState<string>('')
  const [avatarName, setAvatarName] = useState<string>('')
  const [avatarAspect, setAvatarAspect] = useState<AvatarAspectRatio>('9:16')
  const [avatarResolution, setAvatarResolution] = useState<AvatarResolution>('1080p')
  const [preferAvatarV, setPreferAvatarV] = useState<boolean>(true)
  const [avatarList, setAvatarList] = useState<HeyGenAvatarEntry[]>([])
  const [avatarListBusy, setAvatarListBusy] = useState(false)
  const [avatarListError, setAvatarListError] = useState<string | null>(null)
  const [avatarSaved, setAvatarSaved] = useState(false)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [avatarTesting, setAvatarTesting] = useState(false)
  const [avatarResult, setAvatarResult] = useState<AvatarTestResult | null>(null)

  // WaveSpeed read-only key test (Phase 1.1A).
  const [wsTesting, setWsTesting] = useState(false)
  const [wsResult, setWsResult] = useState<WaveSpeedTestResult | null>(null)

  // OBS connection form.
  const [obsHost, setObsHost] = useState('127.0.0.1')
  const [obsPort, setObsPort] = useState('4455')
  const [obsPassword, setObsPassword] = useState('')
  const [obsTesting, setObsTesting] = useState(false)
  const [obsResult, setObsResult] = useState<ObsTestResult | null>(null)

  // Defaults.
  const [language, setLanguage] = useState<AppLanguage>('en')
  const [defaultVoice, setDefaultVoice] = useState('')
  const [defaultsSaved, setDefaultsSaved] = useState(false)
  const [defaultsBusy, setDefaultsBusy] = useState(false)

  // LLM (OpenAgentic) connection — non-secret baseUrl + model.
  const [llmBaseUrl, setLlmBaseUrl] = useState('')
  const [llmModel, setLlmModel] = useState('')
  const [llmSaved, setLlmSaved] = useState(false)
  const [llmBusy, setLlmBusy] = useState(false)
  const [llmTesting, setLlmTesting] = useState(false)
  const [llmResult, setLlmResult] = useState<LlmTestResult | null>(null)

  // Load current settings + key status on mount.
  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const [s, keyStatus] = await Promise.all([
          window.av5.settings.get(),
          window.av5.keys.status()
        ])
        if (!active) return
        setLanguage(s.language)
        setDefaultVoice(s.defaultVoice)
        setObsHost(s.obs.host)
        setObsPort(String(s.obs.port))
        setLlmBaseUrl(s.llm.baseUrl)
        setLlmModel(s.llm.model)
        setVoiceProvider(s.voice.provider)
        setElevenVoiceId(s.voice.elevenlabs.voiceId)
        setElevenVoiceName(s.voice.elevenlabs.voiceName)
        setElevenModelId(s.voice.elevenlabs.modelId)
        setAvatarId(s.avatar.heygen.avatarId)
        setAvatarName(s.avatar.heygen.avatarName)
        setAvatarAspect(s.avatar.heygen.aspectRatio)
        setAvatarResolution(s.avatar.heygen.resolution)
        setPreferAvatarV(s.avatar.heygen.preferAvatarV)
        setStatus(keyStatus)
      } catch {
        if (active) setKeyError('Could not load your saved settings.')
      }
    })()
    return () => {
      active = false
    }
  }, [])

  async function saveKey(name: ApiKeyName): Promise<void> {
    setKeyError(null)
    const value = drafts[name].trim()
    if (!value) {
      setKeyError('Please enter a value before saving.')
      return
    }
    setKeyBusy(name)
    try {
      const next = await window.av5.keys.set(name, value)
      setStatus(next)
      setDrafts((d) => ({ ...d, [name]: '' }))
    } catch {
      setKeyError('Could not save that key. Please try again.')
    } finally {
      setKeyBusy(null)
    }
  }

  async function clearKey(name: ApiKeyName): Promise<void> {
    setKeyError(null)
    setKeyBusy(name)
    try {
      const next = await window.av5.keys.clear(name)
      setStatus(next)
      if (name === 'wavespeed') setWsResult(null)
    } catch {
      setKeyError('Could not clear that key. Please try again.')
    } finally {
      setKeyBusy(null)
    }
  }

  async function testWaveSpeed(): Promise<void> {
    setWsTesting(true)
    setWsResult(null)
    try {
      const result = await window.av5.wavespeed.test()
      setWsResult(result)
    } catch {
      setWsResult({ ok: false, note: 'Something went wrong running the test.' })
    } finally {
      setWsTesting(false)
    }
  }

  async function testObs(): Promise<void> {
    setObsTesting(true)
    setObsResult(null)
    try {
      // Persist host/port (non-secret) so they survive a relaunch. Password is
      // a secret and is saved separately only if entered.
      await window.av5.settings.set({
        obs: { host: obsHost, port: Number(obsPort) }
      })
      if (obsPassword.trim()) {
        await window.av5.keys.set('obsPassword', obsPassword.trim())
        setStatus((s) => ({ ...s, obsPassword: 'set' }))
      }
      const result = await window.av5.obs.test({
        host: obsHost,
        port: Number(obsPort),
        password: obsPassword.trim() || undefined
      })
      setObsResult(result)
    } catch {
      setObsResult({ ok: false, reason: 'Something went wrong running the test.' })
    } finally {
      setObsTesting(false)
    }
  }

  async function saveDefaults(): Promise<void> {
    setDefaultsBusy(true)
    setDefaultsSaved(false)
    try {
      await window.av5.settings.set({ language, defaultVoice })
      setDefaultsSaved(true)
    } catch {
      // Keep silent failure out of the way; surface a gentle hint.
      setDefaultsSaved(false)
    } finally {
      setDefaultsBusy(false)
    }
  }

  async function saveLlm(): Promise<void> {
    setLlmBusy(true)
    setLlmSaved(false)
    try {
      await window.av5.settings.set({
        llm: { baseUrl: llmBaseUrl, model: llmModel }
      })
      setLlmSaved(true)
    } catch {
      setLlmSaved(false)
    } finally {
      setLlmBusy(false)
    }
  }

  async function saveVoiceSettings(): Promise<void> {
    setVoiceBusy(true)
    setVoiceSaved(false)
    setVoiceResult(null)
    try {
      await window.av5.settings.set({
        voice: {
          provider: voiceProvider,
          elevenlabs: {
            voiceId: elevenVoiceId,
            voiceName: elevenVoiceName,
            modelId: elevenModelId
          }
        }
      })
      setVoiceSaved(true)
    } catch {
      setVoiceSaved(false)
    } finally {
      setVoiceBusy(false)
    }
  }

  async function testVoice(): Promise<void> {
    setVoiceTesting(true)
    setVoiceResult(null)
    try {
      // Persist on-screen provider/voice first so the test reflects what's shown.
      await window.av5.settings.set({
        voice: {
          provider: voiceProvider,
          elevenlabs: {
            voiceId: elevenVoiceId,
            voiceName: elevenVoiceName,
            modelId: elevenModelId
          }
        }
      })
      setVoiceResult(await window.av5.voice.test())
    } catch {
      setVoiceResult({ ok: false, reason: 'Something went wrong running the test.' })
    } finally {
      setVoiceTesting(false)
    }
  }

  async function fetchVoices(): Promise<void> {
    setVoiceListBusy(true)
    setVoiceListError(null)
    try {
      const result = await window.av5.voice.listVoices()
      if (result.ok) {
        setVoiceList(result.voices)
        // If nothing selected yet, pick the first (Malay-capable voices float to top).
        if (!elevenVoiceId && result.voices.length > 0) {
          setElevenVoiceId(result.voices[0].voiceId)
          setElevenVoiceName(result.voices[0].name)
          setVoiceSaved(false)
        }
      } else {
        setVoiceListError(result.reason ?? 'Could not fetch voices.')
      }
    } catch {
      setVoiceListError('Could not fetch voices.')
    } finally {
      setVoiceListBusy(false)
    }
  }

  async function saveAvatarSettings(): Promise<void> {
    setAvatarBusy(true)
    setAvatarSaved(false)
    setAvatarResult(null)
    try {
      // Look up the avatar's type from the fetched list (if any) so the cost
      // estimate is accurate without an extra round trip later.
      const match = avatarList.find((a) => a.avatarId === avatarId)
      await window.av5.settings.set({
        avatar: {
          provider: 'heygen',
          heygen: {
            avatarId,
            avatarName,
            avatarType: match?.avatarType,
            aspectRatio: avatarAspect,
            resolution: avatarResolution,
            preferAvatarV
          }
        }
      })
      setAvatarSaved(true)
    } catch {
      setAvatarSaved(false)
    } finally {
      setAvatarBusy(false)
    }
  }

  async function testAvatar(): Promise<void> {
    setAvatarTesting(true)
    setAvatarResult(null)
    try {
      // Persist current avatar settings first so the probe runs against
      // what's on screen.
      await saveAvatarSettings()
      setAvatarResult(await window.av5.avatar.test())
    } catch {
      setAvatarResult({ ok: false, reason: 'Something went wrong running the test.' })
    } finally {
      setAvatarTesting(false)
    }
  }

  async function fetchAvatars(): Promise<void> {
    setAvatarListBusy(true)
    setAvatarListError(null)
    try {
      const result = await window.av5.avatar.listAvatars()
      if (result.ok) {
        setAvatarList(result.avatars)
        // If nothing selected yet, pick the first private one (or first overall).
        if (!avatarId && result.avatars.length > 0) {
          const first = result.avatars[0]
          setAvatarId(first.avatarId)
          setAvatarName(first.name)
          setAvatarSaved(false)
        }
      } else {
        setAvatarListError(result.reason ?? 'Could not fetch avatars.')
      }
    } catch {
      setAvatarListError('Could not fetch avatars.')
    } finally {
      setAvatarListBusy(false)
    }
  }

  function selectAvatar(entry: HeyGenAvatarEntry): void {
    setAvatarId(entry.avatarId)
    setAvatarName(entry.name)
    setAvatarSaved(false)
  }

  async function testLlm(): Promise<void> {
    setLlmTesting(true)
    setLlmResult(null)
    try {
      // Persist baseUrl/model first so the test uses what's on screen.
      await window.av5.settings.set({ llm: { baseUrl: llmBaseUrl, model: llmModel } })
      setLlmResult(await window.av5.llm.test())
    } catch {
      setLlmResult({ ok: false, reason: 'Something went wrong running the test.' })
    } finally {
      setLlmTesting(false)
    }
  }

  return (
    <div className="flex h-full flex-col bg-bg text-text-primary">
      {/* Chrome */}
      <div className="flex items-center justify-between border-b border-border-subtle px-10 py-5">
        <button
          type="button"
          onClick={onBack}
          className="rounded-md bg-surface-elevated px-4 py-2 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
        >
          ← Back
        </button>
        <span className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
          Settings
        </span>
        <span className="w-[72px]" aria-hidden="true" />
      </div>

      <main className="mx-auto w-full max-w-[760px] flex-1 overflow-y-auto px-10 py-12">
        <header className="mb-10">
          <h1 className="text-[2rem] font-semibold leading-[1.13] tracking-[-0.022em]">
            Settings
          </h1>
          <p className="mt-2 text-base text-text-secondary">
            Connect your accounts and OBS. You only need to do this once.
          </p>
        </header>

        {/* API KEYS */}
        <section className="mb-8 rounded-lg border border-border bg-surface-elevated p-6">
          <h2 className="text-xl font-medium">API Keys</h2>
          <p className="mt-1 text-sm text-text-muted">
            Keys are stored securely on this Mac (Keychain). They are never shown
            again after saving.
          </p>

          {keyError && (
            <p className="mt-4 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
              {keyError}
            </p>
          )}

          <div className="mt-5 flex flex-col gap-5">
            {API_KEYS.map(({ name, label, hint }) => {
              const isSet = status[name] === 'set'
              const busy = keyBusy === name
              return (
                <div key={name} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium text-text-primary">
                      {label}
                      <span className="ml-2 text-text-muted">{hint}</span>
                    </label>
                    <span
                      className={`rounded-pill px-2.5 py-0.5 text-xs font-medium ${
                        isSet
                          ? 'bg-status-ready/15 text-status-ready'
                          : 'bg-surface text-text-faint'
                      }`}
                    >
                      {isSet ? 'Set' : 'Not set'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={isSet && !drafts[name] ? '' : drafts[name]}
                      placeholder={isSet ? '•••••••••••• (saved)' : `Enter ${label} key`}
                      onChange={(e) =>
                        setDrafts((d) => ({ ...d, [name]: e.target.value }))
                      }
                      className="flex-1 rounded-md border border-border bg-surface px-3 py-2.5 text-sm text-text-primary placeholder:text-text-faint focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void saveKey(name)}
                      className="rounded-md bg-surface px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
                    >
                      {busy ? 'Saving…' : 'Save'}
                    </button>
                    {isSet && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void clearKey(name)}
                        className="rounded-md px-3 py-2.5 text-sm text-text-muted transition-colors hover:text-danger disabled:opacity-50"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  {name === 'wavespeed' && (
                    <div className="mt-1 flex items-center gap-4">
                      <button
                        type="button"
                        disabled={wsTesting}
                        onClick={() => void testWaveSpeed()}
                        className="rounded-md bg-surface px-4 py-2 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
                      >
                        {wsTesting ? 'Testing…' : 'Test WaveSpeed'}
                      </button>
                      {wsResult && (
                        <span
                          className={`flex items-center gap-2 text-sm ${
                            !wsResult.ok
                              ? 'text-danger'
                              : wsResult.verified
                                ? 'text-status-ready'
                                : 'text-accent'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-pill ${
                              !wsResult.ok
                                ? 'bg-danger'
                                : wsResult.verified
                                  ? 'bg-status-ready'
                                  : 'bg-accent'
                            }`}
                            aria-hidden="true"
                          />
                          {wsResult.note}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* OBS CONNECTION */}
        <section className="mb-8 rounded-lg border border-border bg-surface-elevated p-6">
          <h2 className="text-xl font-medium">OBS Connection</h2>
          <p className="mt-1 text-sm text-text-muted">
            AV5LiveStudio drives a separate OBS Studio. Open OBS and enable its
            WebSocket server, then test the connection.
          </p>

          <div className="mt-5 grid grid-cols-[1fr_140px] gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
                Host
              </label>
              <input
                value={obsHost}
                onChange={(e) => setObsHost(e.target.value)}
                className="rounded-md border border-border bg-surface px-3 py-2.5 font-mono text-sm focus:border-accent focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
                Port
              </label>
              <input
                value={obsPort}
                inputMode="numeric"
                onChange={(e) => setObsPort(e.target.value.replace(/[^0-9]/g, ''))}
                className="rounded-md border border-border bg-surface px-3 py-2.5 font-mono text-sm focus:border-accent focus:outline-none"
              />
            </div>
          </div>
          <div className="mt-3 flex flex-col gap-1.5">
            <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
              Password (optional)
            </label>
            <input
              type="password"
              value={obsPassword}
              placeholder={status.obsPassword === 'set' ? '•••••••••••• (saved)' : 'OBS WebSocket password'}
              onChange={(e) => setObsPassword(e.target.value)}
              className="rounded-md border border-border bg-surface px-3 py-2.5 text-sm placeholder:text-text-faint focus:border-accent focus:outline-none"
            />
          </div>

          <div className="mt-5 flex items-center gap-4">
            <button
              type="button"
              disabled={obsTesting}
              onClick={() => void testObs()}
              className="rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-bg transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {obsTesting ? 'Testing…' : 'Test connection'}
            </button>
            {obsResult && (
              <span
                className={`flex items-center gap-2 text-sm ${
                  obsResult.ok ? 'text-status-ready' : 'text-danger'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-pill ${
                    obsResult.ok ? 'bg-status-ready' : 'bg-danger'
                  }`}
                  aria-hidden="true"
                />
                {obsResult.ok
                  ? `Connected to OBS (v${obsResult.obsVersion})`
                  : obsResult.reason}
              </span>
            )}
          </div>
        </section>

        {/* DEFAULTS */}
        <section className="mb-8 rounded-lg border border-border bg-surface-elevated p-6">
          <h2 className="text-xl font-medium">Defaults</h2>
          <p className="mt-1 text-sm text-text-muted">
            Used as starting points when you create a new script.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
                Default language
              </label>
              <select
                value={language}
                onChange={(e) => {
                  setLanguage(e.target.value as AppLanguage)
                  setDefaultsSaved(false)
                }}
                className="rounded-md border border-border bg-surface px-3 py-2.5 text-sm focus:border-accent focus:outline-none"
              >
                <option value="en">English</option>
                <option value="ms">Bahasa Malaysia</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
                Default voice
              </label>
              <input
                value={defaultVoice}
                placeholder="Choose later (voice phase)"
                onChange={(e) => {
                  setDefaultVoice(e.target.value)
                  setDefaultsSaved(false)
                }}
                className="rounded-md border border-border bg-surface px-3 py-2.5 text-sm placeholder:text-text-faint focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-5 flex items-center gap-4">
            <button
              type="button"
              disabled={defaultsBusy}
              onClick={() => void saveDefaults()}
              className="rounded-md bg-surface px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
            >
              {defaultsBusy ? 'Saving…' : 'Save defaults'}
            </button>
            {defaultsSaved && <span className="text-sm text-status-ready">Saved</span>}
          </div>
        </section>

        {/* VOICE & AUDIO (Phase 1.4A) */}
        <section className="mb-8 rounded-lg border border-border bg-surface-elevated p-6">
          <h2 className="text-xl font-medium">Voice & Audio</h2>
          <p className="mt-1 text-sm text-text-muted">
            Voice provider and TTS settings used when you generate audio for a
            script section.
          </p>

          {/* Active provider */}
          <div className="mt-5 flex flex-col gap-1.5">
            <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
              Active voice provider
            </label>
            <select
              value={voiceProvider}
              onChange={(e) => {
                setVoiceProvider(e.target.value as VoiceProvider)
                setVoiceSaved(false)
                setVoiceResult(null)
              }}
              className="rounded-md border border-border bg-surface px-3 py-2.5 text-sm focus:border-accent focus:outline-none"
            >
              <option value="elevenlabs">ElevenLabs (active)</option>
              <option value="wavespeed">WaveSpeed (key + test only — generation TBD)</option>
            </select>
          </div>

          {/* ElevenLabs group */}
          <div className="mt-7 rounded-md border border-border-subtle bg-surface p-4">
            <h3 className="text-sm font-semibold uppercase tracking-[0.04em] text-text-muted">
              ElevenLabs
            </h3>

            {/* Key row */}
            {(() => {
              const isSet = status.elevenlabs === 'set'
              const busy = keyBusy === 'elevenlabs'
              return (
                <div className="mt-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium text-text-primary">
                      API key
                      <span className="ml-2 text-text-muted">
                        Stored securely on this Mac (Keychain).
                      </span>
                    </label>
                    <span
                      className={`rounded-pill px-2.5 py-0.5 text-xs font-medium ${
                        isSet
                          ? 'bg-status-ready/15 text-status-ready'
                          : 'bg-surface-elevated text-text-faint'
                      }`}
                    >
                      {isSet ? 'Set' : 'Not set'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={isSet && !drafts.elevenlabs ? '' : drafts.elevenlabs}
                      placeholder={isSet ? '•••••••••••• (saved)' : 'Enter ElevenLabs key'}
                      onChange={(e) =>
                        setDrafts((d) => ({ ...d, elevenlabs: e.target.value }))
                      }
                      className="flex-1 rounded-md border border-border bg-surface-elevated px-3 py-2.5 text-sm text-text-primary placeholder:text-text-faint focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void saveKey('elevenlabs')}
                      className="rounded-md bg-surface-elevated px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
                    >
                      {busy ? 'Saving…' : 'Save'}
                    </button>
                    {isSet && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void clearKey('elevenlabs')}
                        className="rounded-md px-3 py-2.5 text-sm text-text-muted transition-colors hover:text-danger disabled:opacity-50"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              )
            })()}

            {/* Voice picker */}
            <div className="mt-5 flex flex-col gap-1.5">
              <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
                Voice
              </label>
              <div className="flex gap-2">
                <select
                  value={elevenVoiceId}
                  onChange={(e) => {
                    const id = e.target.value
                    setElevenVoiceId(id)
                    const match = voiceList.find((v) => v.voiceId === id)
                    setElevenVoiceName(match?.name ?? '')
                    setVoiceSaved(false)
                  }}
                  disabled={voiceList.length === 0}
                  className="flex-1 rounded-md border border-border bg-surface-elevated px-3 py-2.5 text-sm focus:border-accent focus:outline-none disabled:opacity-50"
                >
                  {voiceList.length === 0 && elevenVoiceId && (
                    <option value={elevenVoiceId}>
                      {elevenVoiceName || elevenVoiceId} (saved)
                    </option>
                  )}
                  {voiceList.length === 0 && !elevenVoiceId && (
                    <option value="">— Click "Fetch voices" to load —</option>
                  )}
                  {voiceList.map((v) => {
                    const lang = (v.language ?? '').toLowerCase()
                    const malayLike = /\b(ms|malay|melayu|id|indonesian|bahasa)\b/.test(lang)
                    const tag = v.language ? ` · ${v.language}` : ''
                    const star = malayLike ? '★ ' : ''
                    return (
                      <option key={v.voiceId} value={v.voiceId}>
                        {star}
                        {v.name}
                        {tag}
                      </option>
                    )
                  })}
                </select>
                <button
                  type="button"
                  disabled={voiceListBusy || status.elevenlabs !== 'set'}
                  onClick={() => void fetchVoices()}
                  title={
                    status.elevenlabs === 'set'
                      ? 'Refresh the voice list from ElevenLabs.'
                      : 'Save an ElevenLabs key first.'
                  }
                  className="rounded-md bg-surface-elevated px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
                >
                  {voiceListBusy ? 'Fetching…' : voiceList.length === 0 ? 'Fetch voices' : 'Refresh'}
                </button>
              </div>
              {voiceListError && (
                <p className="text-xs text-danger">{voiceListError}</p>
              )}
              {voiceList.length > 0 && (
                <p className="text-xs text-text-muted">
                  ★ marks Malay/Indonesian-capable voices (sorted to the top).
                </p>
              )}
            </div>

            {/* Model picker */}
            <div className="mt-4 flex flex-col gap-1.5">
              <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
                Model
              </label>
              <select
                value={elevenModelId}
                onChange={(e) => {
                  setElevenModelId(e.target.value)
                  setVoiceSaved(false)
                }}
                className="rounded-md border border-border bg-surface-elevated px-3 py-2.5 text-sm focus:border-accent focus:outline-none"
              >
                {ELEVENLABS_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* WaveSpeed group */}
          <div className="mt-5 rounded-md border border-border-subtle bg-surface p-4">
            <h3 className="text-sm font-semibold uppercase tracking-[0.04em] text-text-muted">
              WaveSpeed
            </h3>
            <p className="mt-2 text-sm text-text-muted">
              The WaveSpeed key is managed in the API Keys section above. The
              read-only "Test WaveSpeed" button there confirms the key reaches
              the API.
            </p>
            <p className="mt-2 text-xs text-text-faint">
              WaveSpeed TTS generation is not yet wired up in this build — use
              ElevenLabs for now. We'll fold it in as a follow-up once the exact
              TTS model + parameters are confirmed.
            </p>
          </div>

          {/* Save / Test */}
          <div className="mt-6 flex items-center gap-4">
            <button
              type="button"
              disabled={voiceBusy}
              onClick={() => void saveVoiceSettings()}
              className="rounded-md bg-surface px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
            >
              {voiceBusy ? 'Saving…' : 'Save voice settings'}
            </button>
            <button
              type="button"
              disabled={
                voiceTesting ||
                (voiceProvider === 'elevenlabs' && status.elevenlabs !== 'set') ||
                (voiceProvider === 'wavespeed' && status.wavespeed !== 'set')
              }
              onClick={() => void testVoice()}
              title={
                voiceProvider === 'elevenlabs'
                  ? status.elevenlabs === 'set'
                    ? 'Probe ElevenLabs (no audio generated, no characters spent).'
                    : 'Save an ElevenLabs key first.'
                  : status.wavespeed === 'set'
                    ? 'Probe WaveSpeed (no credits spent).'
                    : 'Save a WaveSpeed key first.'
              }
              className="rounded-md bg-surface px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
            >
              {voiceTesting ? 'Testing…' : 'Test connection'}
            </button>
            {voiceSaved && <span className="text-sm text-status-ready">Saved</span>}
            {voiceResult && (
              <span
                className={`flex items-center gap-2 text-sm ${
                  voiceResult.ok ? 'text-status-ready' : 'text-danger'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-pill ${
                    voiceResult.ok ? 'bg-status-ready' : 'bg-danger'
                  }`}
                  aria-hidden="true"
                />
                 {voiceResult.ok ? voiceResult.note : voiceResult.reason}
              </span>
            )}
          </div>
        </section>

        {/* AVATAR (Phase 1.5) */}
        <section className="mb-8 rounded-lg border border-border bg-surface-elevated p-6">
          <h2 className="text-xl font-medium">Avatar</h2>
          <p className="mt-1 text-sm text-text-muted">
            HeyGen avatar that lip-syncs to each section&apos;s voice. The
            HeyGen key is managed in the API Keys section above.
          </p>

          {/* Selected avatar preview */}
          {avatarId && (
            <div className="mt-5 flex items-center gap-4 rounded-md border border-border-subtle bg-surface p-3">
              {avatarList.find((a) => a.avatarId === avatarId)?.previewImageUrl ? (
                <img
                  src={
                    avatarList.find((a) => a.avatarId === avatarId)?.previewImageUrl
                  }
                  alt=""
                  className="h-12 w-12 rounded-md object-cover"
                />
              ) : (
                <div
                  className="h-12 w-12 rounded-md bg-surface-elevated"
                  aria-hidden="true"
                />
              )}
              <div className="flex-1">
                <p className="text-sm font-medium text-text-primary">
                  {avatarName || avatarId}
                </p>
                <p className="text-xs text-text-muted">
                  Selected · {avatarAspect} · {avatarResolution}
                </p>
              </div>
            </div>
          )}

          {/* Fetch + grid */}
          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              disabled={avatarListBusy || status.heygen !== 'set'}
              onClick={() => void fetchAvatars()}
              title={
                status.heygen === 'set'
                  ? 'Refresh the avatar list from HeyGen.'
                  : 'Save a HeyGen key first.'
              }
              className="rounded-md bg-surface px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
            >
              {avatarListBusy
                ? 'Fetching…'
                : avatarList.length === 0
                  ? 'Fetch avatars'
                  : 'Refresh avatars'}
            </button>
            {avatarListError && (
              <span className="text-xs text-danger">{avatarListError}</span>
            )}
            {avatarList.length > 0 && (
              <span className="text-xs text-text-muted">
                {avatarList.length} avatars · ★ private · V = Avatar V supported
              </span>
            )}
          </div>

          {avatarList.length > 0 && (
            <div className="mt-4 grid grid-cols-3 gap-3">
              {avatarList.map((a) => {
                const selected = a.avatarId === avatarId
                return (
                  <button
                    key={a.avatarId}
                    type="button"
                    onClick={() => selectAvatar(a)}
                    className={`flex flex-col items-start gap-2 rounded-md border p-3 text-left transition-colors ${
                      selected
                        ? 'border-accent bg-accent/10'
                        : 'border-border bg-surface hover:bg-surface-hover'
                    }`}
                  >
                    <div className="relative w-full">
                      {a.previewImageUrl ? (
                        <img
                          src={a.previewImageUrl}
                          alt=""
                          className="h-24 w-full rounded-md object-cover"
                        />
                      ) : (
                        <div
                          className="h-24 w-full rounded-md bg-surface-elevated"
                          aria-hidden="true"
                        />
                      )}
                      <div className="absolute right-1 top-1 flex gap-1">
                        {a.ownership === 'private' && (
                          <span className="rounded-pill bg-bg/80 px-1.5 py-0.5 text-[10px] font-medium text-accent">
                            ★ Yours
                          </span>
                        )}
                        {a.supportsAvatarV && (
                          <span className="rounded-pill bg-accent/90 px-1.5 py-0.5 text-[10px] font-medium text-bg">
                            V
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-sm font-medium text-text-primary">{a.name}</p>
                    {a.gender && (
                      <p className="text-xs text-text-muted">{a.gender}</p>
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {/* Aspect / Resolution / Engine preference */}
          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
                Aspect ratio
              </label>
              <select
                value={avatarAspect}
                onChange={(e) => {
                  setAvatarAspect(e.target.value as AvatarAspectRatio)
                  setAvatarSaved(false)
                }}
                className="rounded-md border border-border bg-surface px-3 py-2.5 text-sm focus:border-accent focus:outline-none"
              >
                <option value="9:16">9:16 (vertical / TikTok)</option>
                <option value="16:9">16:9 (landscape)</option>
                <option value="1:1">1:1 (square)</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
                Resolution
              </label>
              <select
                value={avatarResolution}
                onChange={(e) => {
                  setAvatarResolution(e.target.value as AvatarResolution)
                  setAvatarSaved(false)
                }}
                className="rounded-md border border-border bg-surface px-3 py-2.5 text-sm focus:border-accent focus:outline-none"
              >
                <option value="1080p">1080p</option>
                <option value="720p">720p</option>
              </select>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-3">
            <input
              id="prefer-avatar-v"
              type="checkbox"
              checked={preferAvatarV}
              onChange={(e) => {
                setPreferAvatarV(e.target.checked)
                setAvatarSaved(false)
              }}
              className="mt-1 h-4 w-4 rounded border-border bg-surface text-accent focus:ring-accent"
            />
            <label htmlFor="prefer-avatar-v" className="text-sm text-text-secondary">
              Use Avatar V when supported
              <span className="ml-2 text-text-muted">
                (newer engine — better quality where available; falls back to
                Avatar IV automatically)
              </span>
            </label>
          </div>

          {/* Save / Test */}
          <div className="mt-6 flex items-center gap-4">
            <button
              type="button"
              disabled={avatarBusy}
              onClick={() => void saveAvatarSettings()}
              className="rounded-md bg-surface px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
            >
              {avatarBusy ? 'Saving…' : 'Save avatar settings'}
            </button>
            <button
              type="button"
              disabled={avatarTesting || status.heygen !== 'set'}
              onClick={() => void testAvatar()}
              title={
                status.heygen === 'set'
                  ? 'Probe HeyGen (no render, no credits spent).'
                  : 'Save a HeyGen key first.'
              }
              className="rounded-md bg-surface px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
            >
              {avatarTesting ? 'Testing…' : 'Test connection'}
            </button>
            {avatarSaved && <span className="text-sm text-status-ready">Saved</span>}
            {avatarResult && (
              <span
                className={`flex items-center gap-2 text-sm ${
                  avatarResult.ok ? 'text-status-ready' : 'text-danger'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-pill ${
                    avatarResult.ok ? 'bg-status-ready' : 'bg-danger'
                  }`}
                  aria-hidden="true"
                />
                {avatarResult.ok ? avatarResult.note : avatarResult.reason}
              </span>
            )}
          </div>
        </section>

        {/* LLM (OpenAGENTIC) */}
        <section className="mb-8 rounded-lg border border-border bg-surface-elevated p-6">
          <h2 className="text-xl font-medium">Script AI (OpenAgentic)</h2>
          <p className="mt-1 text-sm text-text-muted">
            Where scripts are generated. The API key is set above; these point the
            app at the right endpoint and model.
          </p>

          <div className="mt-5 flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
                Base URL
              </label>
              <input
                value={llmBaseUrl}
                placeholder="https://api.openagentic.com/v1"
                onChange={(e) => {
                  setLlmBaseUrl(e.target.value)
                  setLlmSaved(false)
                  setLlmResult(null)
                }}
                className="rounded-md border border-border bg-surface px-3 py-2.5 font-mono text-sm focus:border-accent focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
                Model
              </label>
              <input
                value={llmModel}
                placeholder="gpt-4o-mini"
                onChange={(e) => {
                  setLlmModel(e.target.value)
                  setLlmSaved(false)
                  setLlmResult(null)
                }}
                className="rounded-md border border-border bg-surface px-3 py-2.5 font-mono text-sm focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-5 flex items-center gap-4">
            <button
              type="button"
              disabled={llmBusy}
              onClick={() => void saveLlm()}
              className="rounded-md bg-surface px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
            >
              {llmBusy ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              disabled={llmTesting}
              onClick={() => void testLlm()}
              className="rounded-md bg-surface px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
            >
              {llmTesting ? 'Testing…' : 'Test connection'}
            </button>
            {llmSaved && <span className="text-sm text-status-ready">Saved</span>}
            {llmResult && (
              <span
                className={`flex items-center gap-2 text-sm ${
                  llmResult.ok ? 'text-status-ready' : 'text-danger'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-pill ${
                    llmResult.ok ? 'bg-status-ready' : 'bg-danger'
                  }`}
                  aria-hidden="true"
                />
                {llmResult.ok ? llmResult.note : llmResult.reason}
              </span>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}

export default Settings
