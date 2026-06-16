import { useEffect, useState } from 'react'
import PipelineStepper from '../components/PipelineStepper'
import type {
  Script,
  ScriptSummary,
  StudioSession,
  StudioState,
  StudioPreviewFrame
} from '../../../types'

interface StudioProps {
  onBack: () => void
  onOpenScripts: () => void
  onOpenSettings: () => void
}

type StudioStatus = 'idle' | 'connecting' | 'building' | 'ready' | 'live' | 'error'

function getStatusLabel(state: StudioState): string {
  switch (state) {
    case 'idle':
      return 'Idle'
    case 'connecting':
      return 'Connecting...'
    case 'building':
      return 'Building scene...'
    case 'ready':
      return 'Ready'
    case 'live':
      return 'LIVE'
    case 'error':
      return 'Error'
  }
}

function getStatusColor(state: StudioState): string {
  switch (state) {
    case 'ready':
      return 'bg-status-ready text-bg'
    case 'live':
      return 'bg-status-live text-bg'
    case 'error':
      return 'bg-danger text-bg'
    default:
      return 'bg-surface-hover text-text-secondary'
  }
}

function Studio({ onBack, onOpenScripts, onOpenSettings }: StudioProps): JSX.Element {
  const [scripts, setScripts] = useState<ScriptSummary[]>([])
  const [selectedScriptId, setSelectedScriptId] = useState<string>('')
  const [script, setScript] = useState<Script | null>(null)
  const [session, setSession] = useState<StudioSession | null>(null)
  const [previewFrame, setPreviewFrame] = useState<StudioPreviewFrame | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      const [scriptsList, currentState] = await Promise.all([
        window.av5.scripts.list(),
        window.av5.studio.getState()
      ])
      setScripts(scriptsList)
      if (currentState) {
        setSession(currentState)
        const s = await window.av5.scripts.get(currentState.scriptId)
        setScript(s)
        setSelectedScriptId(currentState.scriptId)
      } else {
        const firstReadyScript = scriptsList.find(
          (s) => s.status === 'avatar_ready' || s.status === 'live_ready'
        )
        if (firstReadyScript) {
          setSelectedScriptId(firstReadyScript.id)
        }
      }
    })()

    const unsubState = window.av5.studio.onStateChange((s) => {
      setSession(s)
      if (s) {
        void window.av5.scripts.get(s.scriptId).then(setScript)
        setSelectedScriptId(s.scriptId)
      } else {
        // Session ended — keep script loaded so user can start a new session
        // without having to re-select the script
        setPreviewFrame(null)
      }
    })

    const unsubFrame = window.av5.studio.onPreviewFrame((frame) => {
      setPreviewFrame(frame)
    })

    return () => {
      unsubState()
      unsubFrame()
    }
  }, [])

  useEffect(() => {
    if (!selectedScriptId) {
      setScript(null)
      return
    }
    void window.av5.scripts.get(selectedScriptId).then(setScript)
  }, [selectedScriptId])

  const readyScripts = scripts.filter(
    (s) => s.status === 'avatar_ready' || s.status === 'live_ready'
  )

  const firstReadySection = script?.sections.find(
    (s) => s.avatar.status === 'ready'
  )

  const handleStartSession = async () => {
    if (!script || !firstReadySection) return
    setError(null)
    setIsLoading(true)
    try {
      // Pre-flight: check OBS connection using saved settings
      const settings = await window.av5.settings.get()
      const obsResult = await window.av5.obs.test({
        host: settings.obs.host,
        port: settings.obs.port
      })
      if (!obsResult.ok) {
        setError(
          obsResult.reason === 'Could not connect to OBS'
            ? 'OBS is not connected. Please open OBS and ensure the WebSocket server is running on port 4455, then try again.'
            : obsResult.reason ?? 'Could not connect to OBS. Check that OBS is running with WebSocket enabled.'
        )
        return
      }
      const result = await window.av5.studio.start({
        scriptId: script.id,
        sectionId: firstReadySection.id
      })
      setSession(result)
    } catch (error) {
      console.error('Failed to start studio session:', error)
      setError(
        error instanceof Error
          ? error.message
          : 'Something went wrong starting the session. Please try again.'
      )
    } finally {
      setIsLoading(false)
    }
  }

  const handleStopSession = async () => {
    try {
      await window.av5.studio.stop()
    } catch (err) {
      console.error('Failed to stop session:', err)
      setError('Could not end the session cleanly. You may need to restart the app.')
    }
  }

  const handleGoLive = async () => {
    setError(null)
    try {
      await window.av5.studio.goLive()
    } catch (err) {
      console.error('Failed to go live:', err)
      setError(
        err instanceof Error
          ? `Could not go live: ${err.message}`
          : 'Could not go live. Check OBS settings and stream configuration.'
      )
    }
  }

  const handleStopLive = async () => {
    setError(null)
    try {
      await window.av5.studio.stopLive()
    } catch (err) {
      console.error('Failed to stop live:', err)
      setError('Could not stop the live stream cleanly.')
    }
  }

  const handleSwitchSection = async (sectionId: string) => {
    setError(null)
    try {
      await window.av5.studio.switchSection(sectionId)
    } catch (err) {
      console.error('Failed to switch section:', err)
      setError('Could not switch to that section. Try again.')
    }
  }

  const status: StudioStatus = session?.state ?? 'idle'
  const isSessionActive = status !== 'idle' && status !== 'error'
  const isError = status === 'error'

  return (
    <div className="flex h-full flex-col bg-bg text-text-primary">
      <div className="flex items-center justify-between border-b border-border-subtle pr-10">
        <div className="flex-1">
          <PipelineStepper
            active="studio"
            completed={['product', 'script', 'voice', 'avatar']}
            onProductClick={onBack}
            onScriptClick={onOpenScripts}
          />
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="rounded-md bg-surface-elevated px-4 py-2 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
        >
          Settings
        </button>
      </div>

      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col px-10 py-8">
        <button
          type="button"
          onClick={onBack}
          className="mb-4 self-start rounded-md px-3 py-1.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
        >
          ← Back
        </button>

        <h1 className="mb-6 text-2xl font-semibold tracking-tight">
          Studio
        </h1>

        {!isSessionActive && (
          <div className="flex flex-1 items-center justify-center">
            <div className="flex w-full max-w-md flex-col gap-4">
              <div>
                <label className="mb-2 block text-sm text-text-secondary">
                  Select a script
                </label>
                <select
                  value={selectedScriptId}
                  onChange={(e) => setSelectedScriptId(e.target.value)}
                  className="w-full rounded-md bg-surface px-3 py-2 text-sm text-text-primary outline-none focus:ring-2 focus:ring-accent"
                >
                  <option value="">No script selected</option>
                  {readyScripts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                {readyScripts.length === 0 && (
                  <p className="mt-2 text-sm text-text-muted">
                    No scripts with avatar videos ready. Generate avatar videos first.
                  </p>
                )}
              </div>

              {script && firstReadySection && (
                <div className="rounded-md border border-border bg-surface p-4">
                  <p className="mb-1 text-sm font-medium text-text-primary">{script.name}</p>
                  <p className="text-sm text-text-muted">
                    {script.sections.length} sections · {script.language.toUpperCase()}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={handleStartSession}
                disabled={!script || !firstReadySection || isLoading}
                className="w-full rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-bg transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isLoading ? 'Starting...' : 'Start Studio Session'}
              </button>

              {isError && session?.error && (
                <div className="rounded-md border border-danger bg-surface p-4">
                  <p className="text-sm text-danger">{session.error}</p>
                </div>
              )}

              {error && (
                <div className="rounded-md border border-danger bg-surface p-4">
                  <p className="text-sm text-danger">{error}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {isSessionActive && session && (
          <div className="flex flex-1 flex-col gap-6">
            <div className="flex flex-1 items-center justify-center">
              <div
                className={`relative aspect-[9/16] w-full max-w-[400px] overflow-hidden rounded-lg border-2 ${
                  status === 'live' ? 'border-status-live' : 'border-border'
                } bg-surface`}
              >
                {previewFrame ? (
                  <img
                    src={previewFrame.imageData}
                    alt="Preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <p className="text-sm text-text-muted">Preview offline</p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-md border border-border bg-surface p-4">
              <div className="flex items-center gap-4">
                <select
                  value={session.sectionId}
                  onChange={(e) => handleSwitchSection(e.target.value)}
                  className="rounded-md bg-surface-elevated px-3 py-2 text-sm text-text-primary outline-none focus:ring-2 focus:ring-accent"
                >
                  {script?.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title || `Section ${s.order + 1}`}
                    </option>
                  ))}
                </select>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusColor(
                    status
                  )}`}
                >
                  {getStatusLabel(status)}
                </span>
              </div>

              <div className="flex gap-2">
                {status === 'ready' && (
                  <button
                    type="button"
                    onClick={handleGoLive}
                    className="rounded-md bg-danger px-4 py-2 text-sm font-medium text-bg transition-colors hover:bg-danger/90"
                  >
                    Go Live
                  </button>
                )}
                {status === 'live' && (
                  <button
                    type="button"
                    onClick={handleStopLive}
                    className="rounded-md bg-surface-elevated px-4 py-2 text-sm text-text-primary transition-colors hover:bg-surface-hover"
                  >
                    Stop Live
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleStopSession}
                  className="rounded-md bg-surface-elevated px-4 py-2 text-sm text-text-primary transition-colors hover:bg-surface-hover"
                >
                  End Session
                </button>
              </div>
            </div>

            {script && (
              <div className="rounded-md border border-border bg-surface p-4">
                <p className="mb-1 text-sm font-medium text-text-primary">{script.name}</p>
                <p className="text-sm text-text-muted">
                  {script.sections.length} sections · {script.language.toUpperCase()} · Scene:{' '}
                  <span className="font-mono text-xs">{session.sceneName}</span>
                </p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}

export default Studio
