import { useEffect, useState } from 'react'
import type {
  AppLanguage,
  ApiKeyName,
  LlmTestResult,
  ObsTestResult,
  SecretName,
  SecretStatusMap,
  WaveSpeedTestResult
} from '../../../types'

interface SettingsProps {
  onBack: () => void
}

const API_KEYS: ReadonlyArray<{ name: ApiKeyName; label: string; hint: string }> = [
  { name: 'openagentic', label: 'OpenAgentic', hint: 'Script writing & translation' },
  { name: 'elevenlabs', label: 'ElevenLabs', hint: 'Voice / text-to-speech' },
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
