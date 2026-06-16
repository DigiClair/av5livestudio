import { useEffect, useRef, useState } from 'react'
import PipelineStepper from '../components/PipelineStepper'
import type {
  AppLanguage,
  AvatarAspectRatio,
  AvatarProgressEvent,
  AvatarResolution,
  CostEstimate,
  ProductSummary,
  Script,
  ScriptCostEstimate,
  ScriptSection,
  ScriptSummary,
  SectionAvatar,
  SectionType,
  SectionVoice,
  VoiceProvider
} from '../../../types'

interface ScriptEditorProps {
  onBack: () => void
  onOpenProducts: () => void
  onOpenSettings: () => void
  onOpenStudio?: () => void
}

interface VoiceMismatch {
  level: 'warn' | 'soft'
  text: string
}

/**
 * Build the language/voice mismatch message (Phase 1.4A — provider-aware).
 *
 *   ElevenLabs: tag the configured voice using its API language metadata. If
 *   the script is Bahasa Malaysia and the voice doesn't claim Malay/Indonesian
 *   (or 'multilingual'), warn. If language metadata isn't available yet
 *   (operator hasn't fetched the voice list), show a soft note.
 *
 *   WaveSpeed: stubbed in 1.4A — always show the soft "preview before live"
 *   note since we have no language metadata to match against.
 */
function buildMismatch(args: {
  scriptLanguage: AppLanguage
  provider: VoiceProvider
  voiceId: string
  voiceLanguage: string | undefined
}): VoiceMismatch | null {
  if (args.provider === 'wavespeed') {
    return {
      level: 'soft',
      text: 'WaveSpeed TTS is not yet wired up — switch to ElevenLabs in Settings to generate audio.'
    }
  }
  // ElevenLabs path.
  if (!args.voiceId) {
    return {
      level: 'soft',
      text: 'No ElevenLabs voice selected yet — pick one in Settings (Voice & Audio).'
    }
  }
  if (!args.voiceLanguage) {
    return {
      level: 'soft',
      text: 'Voice language not loaded — preview before using on-stream, or refresh voices in Settings.'
    }
  }
  const lang = args.voiceLanguage.toLowerCase()
  if (args.scriptLanguage === 'ms') {
    const okMs = /\b(ms|malay|melayu|id|indonesian|bahasa|multi(lingual)?)\b/.test(lang)
    if (okMs) return null
    return {
      level: 'warn',
      text: `This script is in Bahasa Malaysia but the selected voice (${args.voiceId}) reports language "${args.voiceLanguage}". The generated audio may sound unnatural — preview before using on-stream.`
    }
  }
  // 'en'
  const okEn = /\b(en|english|us|uk|gb|au|multi(lingual)?)\b/.test(lang)
  if (okEn) return null
  return {
    level: 'warn',
    text: `This script is in English but the selected voice reports language "${args.voiceLanguage}". The generated audio may sound unnatural — preview before using on-stream.`
  }
}

type Mode = 'list' | 'new' | 'edit'

const SECTION_TYPES: ReadonlyArray<{ type: SectionType; label: string }> = [
  { type: 'welcome', label: 'Welcome' },
  { type: 'intro', label: 'Intro' },
  { type: 'benefit', label: 'Benefits' },
  { type: 'proof', label: 'Proof' },
  { type: 'objection', label: 'Objections' },
  { type: 'faq', label: 'FAQ' },
  { type: 'offer', label: 'Offer' },
  { type: 'cta', label: 'Call to action' },
  { type: 'transition', label: 'Transition' },
  { type: 'closing', label: 'Closing' }
]

// Sensible default set preselected for a new script.
const DEFAULT_SECTIONS: SectionType[] = [
  'welcome',
  'intro',
  'benefit',
  'proof',
  'offer',
  'cta',
  'closing'
]

const STATUS_LABEL: Record<Script['status'], string> = {
  draft: 'Draft',
  generated: 'Generated',
  voice_ready: 'Voice Ready',
  avatar_ready: 'Avatar Ready',
  live_ready: 'Ready to Go Live'
}

function ScriptEditor({ onBack, onOpenProducts, onOpenSettings, onOpenStudio }: ScriptEditorProps): JSX.Element {
  const [mode, setMode] = useState<Mode>('list')
  const [scripts, setScripts] = useState<ScriptSummary[]>([])
  const [products, setProducts] = useState<ProductSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)

  // Settings-derived defaults (Phase 1.4A — language default; active voice
  // metadata for the mismatch warning + provider label).
  const [defaultLanguage, setDefaultLanguage] = useState<AppLanguage>('en')
  const [activeProvider, setActiveProvider] = useState<VoiceProvider>('elevenlabs')
  const [activeVoiceId, setActiveVoiceId] = useState<string>('')
  const [activeVoiceName, setActiveVoiceName] = useState<string>('')
  const [activeVoiceModel, setActiveVoiceModel] = useState<string>('eleven_multilingual_v2')
  /** Language tag for the currently selected ElevenLabs voice (if known). */
  const [activeVoiceLanguage, setActiveVoiceLanguage] = useState<string | undefined>(
    undefined
  )

  // Avatar (Phase 1.5) — Settings-derived metadata for the per-section row.
  const [activeAvatarId, setActiveAvatarId] = useState<string>('')
  const [activeAvatarName, setActiveAvatarName] = useState<string>('')
  const [activeAvatarAspect, setActiveAvatarAspect] = useState<AvatarAspectRatio>('9:16')
  const [activeAvatarResolution, setActiveAvatarResolution] = useState<AvatarResolution>(
    '1080p'
  )

  // New-script form.
  const [productId, setProductId] = useState('')
  const [language, setLanguage] = useState<AppLanguage>('en')
  const [picked, setPicked] = useState<SectionType[]>(DEFAULT_SECTIONS)
  const [toneNote, setToneNote] = useState('')
  const [generating, setGenerating] = useState(false)
  const [genError, setGenError] = useState<string | null>(null)

  // Editing an existing/just-generated script.
  const [current, setCurrent] = useState<Script | null>(null)
  const [saving, setSaving] = useState(false)
  const [dragIndex, setDragIndex] = useState<number | null>(null)

  // Voice generation state — keyed by sectionId.
  const [voiceBusy, setVoiceBusy] = useState<Set<string>>(new Set())
  const [voiceAllRunning, setVoiceAllRunning] = useState(false)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  // Audio source URLs by sectionId so playback can be triggered from anywhere.
  const [audioUrls, setAudioUrls] = useState<Record<string, string | null>>({})
  // Pause-others-on-play registry — covers BOTH <audio> and <video>
  // (Phase 1.5: only one media plays at a time across the whole editor).
  const mediaRefs = useRef<Map<string, HTMLMediaElement | null>>(new Map())

  // Avatar generation state — keyed by sectionId.
  const [avatarBusy, setAvatarBusy] = useState<Set<string>>(new Set())
  const [avatarAllRunning, setAvatarAllRunning] = useState(false)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  /** av5video:// URLs by sectionId so the per-section <video> can play. */
  const [videoUrls, setVideoUrls] = useState<Record<string, string | null>>({})
  /** Live progress phase per section (mirrors IPC progress events). */
  const [avatarPhase, setAvatarPhase] = useState<
    Record<string, AvatarProgressEvent['phase'] | null>
  >({})

  // Cost estimate for the whole script (recomputed after voice changes).
  const [scriptEstimate, setScriptEstimate] = useState<ScriptCostEstimate | null>(null)
  /** Confirmation modal for "Generate Avatar for All Sections". */
  const [avatarConfirmOpen, setAvatarConfirmOpen] = useState(false)

  async function refresh(): Promise<void> {
    setLoading(true)
    try {
      const [s, p, settings] = await Promise.all([
        window.av5.scripts.list(),
        window.av5.products.list(),
        window.av5.settings.get()
      ])
      setScripts(s)
      setProducts(p)
      setDefaultLanguage(settings.language)
      setActiveProvider(settings.voice.provider)
      setActiveVoiceId(settings.voice.elevenlabs.voiceId)
      setActiveVoiceName(settings.voice.elevenlabs.voiceName)
      setActiveVoiceModel(settings.voice.elevenlabs.modelId)
      setActiveAvatarId(settings.avatar.heygen.avatarId)
      setActiveAvatarName(settings.avatar.heygen.avatarName)
      setActiveAvatarAspect(settings.avatar.heygen.aspectRatio)
      setActiveAvatarResolution(settings.avatar.heygen.resolution)
      setListError(null)
    } catch {
      setListError('Could not load your scripts.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  // Subscribe to mid-render progress events emitted from main during avatar
  // generation. Each event updates the section's live phase label.
  useEffect(() => {
    const unsubscribe = window.av5.avatar.onProgress((event) => {
      setAvatarPhase((prev) => ({ ...prev, [event.sectionId]: event.phase }))
    })
    return () => {
      unsubscribe()
    }
  }, [])

  function startNew(): void {
    setGenError(null)
    setProductId(products[0]?.id ?? '')
    // Phase 1.4 fix: honor the Settings default language for new scripts.
    // Existing scripts keep their saved language (set when openScript loads).
    setLanguage(defaultLanguage)
    setPicked(DEFAULT_SECTIONS)
    setToneNote('')
    setMode('new')
  }

  function toggleSection(type: SectionType): void {
    setPicked((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    )
  }

  async function generate(): Promise<void> {
    if (!productId) {
      setGenError('Pick a product first.')
      return
    }
    if (picked.length === 0) {
      setGenError('Choose at least one section.')
      return
    }
    setGenerating(true)
    setGenError(null)
    try {
      // Keep the picked sections in canonical order for a natural script flow.
      const ordered = SECTION_TYPES.map((s) => s.type).filter((t) => picked.includes(t))
      const script = await window.av5.scripts.generate({
        productId,
        sectionTypes: ordered,
        language,
        toneNote: toneNote.trim() || undefined
      })
      setCurrent(script)
      setMode('edit')
      await loadAudioUrlsFor(script)
      await loadVideoUrlsFor(script)
      void refreshEstimate(script.id)
      await refresh()
    } catch (error) {
      setGenError(error instanceof Error ? error.message : 'Could not generate the script.')
    } finally {
      setGenerating(false)
    }
  }

  async function loadAudioUrlsFor(script: Script): Promise<void> {
    const next: Record<string, string | null> = {}
    await Promise.all(
      script.sections.map(async (s) => {
        if (s.voice?.status === 'ready') {
          try {
            const src = await window.av5.voice.audioPath(script.id, s.id)
            next[s.id] = src.url
          } catch {
            next[s.id] = null
          }
        } else {
          next[s.id] = null
        }
      })
    )
    setAudioUrls(next)
  }

  async function loadVideoUrlsFor(script: Script): Promise<void> {
    const next: Record<string, string | null> = {}
    await Promise.all(
      script.sections.map(async (s) => {
        if (s.avatar?.status === 'ready') {
          try {
            const src = await window.av5.avatar.videoPath(script.id, s.id)
            next[s.id] = src.url
          } catch {
            next[s.id] = null
          }
        } else {
          next[s.id] = null
        }
      })
    )
    setVideoUrls(next)
  }

  async function refreshEstimate(scriptId: string): Promise<void> {
    try {
      const est = await window.av5.avatar.estimate(scriptId)
      setScriptEstimate(est)
    } catch {
      setScriptEstimate(null)
    }
  }

  async function openScript(id: string): Promise<void> {
    try {
      const script = await window.av5.scripts.get(id)
      if (script) {
        setCurrent(script)
        setMode('edit')
        await loadAudioUrlsFor(script)
        await loadVideoUrlsFor(script)
        void refreshEstimate(script.id)
      }
    } catch {
      setListError('Could not open that script.')
    }
  }

  async function refreshCurrent(): Promise<void> {
    if (!current) return
    try {
      const fresh = await window.av5.scripts.get(current.id)
      if (fresh) {
        setCurrent(fresh)
        await loadAudioUrlsFor(fresh)
        await loadVideoUrlsFor(fresh)
        void refreshEstimate(fresh.id)
      }
    } catch {
      /* keep stale state rather than crash the editor */
    }
  }

  function pauseOthers(except: string): void {
    mediaRefs.current.forEach((el, key) => {
      if (key !== except && el && !el.paused) {
        el.pause()
      }
    })
  }

  async function generateOne(sectionId: string): Promise<void> {
    if (!current) return
    setVoiceError(null)
    setVoiceBusy((prev) => new Set(prev).add(sectionId))
    try {
      const result = await window.av5.voice.generate(current.id, sectionId)
      if (!result.ok && result.message) {
        setVoiceError(result.message)
      }
    } catch (error) {
      setVoiceError(error instanceof Error ? error.message : 'Could not generate audio.')
    } finally {
      setVoiceBusy((prev) => {
        const next = new Set(prev)
        next.delete(sectionId)
        return next
      })
      await refreshCurrent()
      await refresh() // also refresh the list for the aggregate Voice Ready chip
    }
  }

  async function generateAllVoice(): Promise<void> {
    if (!current) return
    setVoiceError(null)
    setVoiceAllRunning(true)
    try {
      const out = await window.av5.voice.generateAll(current.id)
      const failures = out.results.filter((r) => !r.ok)
      if (failures.length > 0) {
        setVoiceError(
          `${failures.length} of ${out.results.length} sections failed. ` +
            (failures[0].message ?? '')
        )
      }
    } catch (error) {
      setVoiceError(error instanceof Error ? error.message : 'Could not generate audio.')
    } finally {
      setVoiceAllRunning(false)
      await refreshCurrent()
      await refresh()
    }
  }

  async function clearVoice(sectionId: string): Promise<void> {
    if (!current) return
    setVoiceError(null)
    try {
      await window.av5.voice.clear(current.id, sectionId)
    } catch (error) {
      setVoiceError(error instanceof Error ? error.message : 'Could not clear audio.')
    }
    await refreshCurrent()
    await refresh()
  }

  async function generateOneAvatar(sectionId: string): Promise<void> {
    if (!current) return
    setAvatarError(null)
    setAvatarPhase((prev) => ({ ...prev, [sectionId]: 'uploading' }))
    setAvatarBusy((prev) => new Set(prev).add(sectionId))
    try {
      const result = await window.av5.avatar.generate(current.id, sectionId)
      if (!result.ok && result.message) {
        setAvatarError(result.message)
      }
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : 'Could not generate avatar.')
    } finally {
      setAvatarPhase((prev) => ({ ...prev, [sectionId]: null }))
      setAvatarBusy((prev) => {
        const next = new Set(prev)
        next.delete(sectionId)
        return next
      })
      await refreshCurrent()
      await refresh()
    }
  }

  async function generateAllAvatar(): Promise<void> {
    if (!current) return
    setAvatarError(null)
    setAvatarConfirmOpen(false)
    setAvatarAllRunning(true)
    try {
      const out = await window.av5.avatar.generateAll(current.id)
      const failures = out.results.filter((r) => !r.ok)
      if (failures.length > 0) {
        setAvatarError(
          `${failures.length} of ${out.results.length} sections failed. ` +
            (failures[0].message ?? '')
        )
      }
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : 'Could not generate avatars.')
    } finally {
      setAvatarAllRunning(false)
      await refreshCurrent()
      await refresh()
    }
  }

  async function clearAvatar(sectionId: string): Promise<void> {
    if (!current) return
    setAvatarError(null)
    try {
      await window.av5.avatar.clear(current.id, sectionId)
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : 'Could not clear avatar.')
    }
    await refreshCurrent()
    await refresh()
  }

  async function saveCurrent(): Promise<void> {
    if (!current) return
    setSaving(true)
    try {
      const reindexed = current.sections.map((s, i) => ({ ...s, order: i }))
      const saved = await window.av5.scripts.save({ ...current, sections: reindexed })
      setCurrent(saved)
      await refresh()
    } catch {
      setListError('Could not save the script.')
    } finally {
      setSaving(false)
    }
  }

  // Delete confirmation target.
  const [confirmDelete, setConfirmDelete] = useState<ScriptSummary | null>(null)

  async function deleteScript(): Promise<void> {
    if (!confirmDelete) return
    try {
      await window.av5.scripts.delete(confirmDelete.id)
      if (current?.id === confirmDelete.id) {
        setCurrent(null)
        setMode('list')
      }
      setConfirmDelete(null)
      await refresh()
    } catch {
      setListError('Could not delete that script.')
      setConfirmDelete(null)
    }
  }

  function updateSection(index: number, patch: Partial<ScriptSection>): void {
    if (!current) return
    const sections = current.sections.map((s, i) => (i === index ? { ...s, ...patch } : s))
    setCurrent({ ...current, sections })
  }

  function removeSection(index: number): void {
    if (!current) return
    const sections = current.sections.filter((_, i) => i !== index)
    setCurrent({ ...current, sections })
  }

  function addSection(type: SectionType): void {
    if (!current) return
    const newSection: ScriptSection = {
      id: `tmp-${Date.now()}`,
      type,
      title: SECTION_TYPES.find((s) => s.type === type)?.label ?? type,
      spokenText: '',
      order: current.sections.length,
      voice: {
        status: 'none',
        provider: activeProvider,
        voice: '',
        model: '',
        format: 'wav',
        path: null,
        durationMs: null,
        generatedAt: null,
        error: null
      },
      avatar: {
        status: 'none',
        provider: 'heygen',
        avatarId: activeAvatarId,
        avatarName: activeAvatarName,
        aspectRatio: activeAvatarAspect,
        resolution: activeAvatarResolution,
        engineUsed: null,
        path: null,
        heygenVideoId: null,
        heygenAssetId: null,
        durationMs: null,
        generatedAt: null,
        error: null
      }
    }
    setCurrent({ ...current, sections: [...current.sections, newSection] })
  }

  function move(from: number, to: number): void {
    if (!current || to < 0 || to >= current.sections.length) return
    const sections = [...current.sections]
    const [moved] = sections.splice(from, 1)
    sections.splice(to, 0, moved)
    setCurrent({ ...current, sections })
  }

  const productName = (id: string): string =>
    products.find((p) => p.id === id)?.name ?? 'Unknown product'

  return (
    <div className="flex h-full flex-col bg-bg text-text-primary">
      {/* Chrome */}
      <div className="flex items-center justify-between border-b border-border-subtle pr-10">
        <div className="flex-1">
          <PipelineStepper
            active="script"
            completed={['product']}
            onProductClick={onOpenProducts}
            onStudioClick={onOpenStudio}
          />
        </div>
        <button
          type="button"
          onClick={onBack}
          className="rounded-md bg-surface-elevated px-4 py-2 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
        >
          ← Home
        </button>
      </div>

      <main className="mx-auto w-full max-w-[1000px] flex-1 overflow-y-auto px-10 py-12">
        {mode === 'list' && (
          <ListView
            scripts={scripts}
            loading={loading}
            error={listError}
            productName={productName}
            onNew={startNew}
            onOpen={(id) => void openScript(id)}
            onDelete={(s) => setConfirmDelete(s)}
            hasProducts={products.length > 0}
            onOpenProducts={onOpenProducts}
          />
        )}

        {mode === 'new' && (
          <NewView
            products={products}
            productId={productId}
            setProductId={setProductId}
            language={language}
            setLanguage={setLanguage}
            picked={picked}
            toggleSection={toggleSection}
            toneNote={toneNote}
            setToneNote={setToneNote}
            generating={generating}
            error={genError}
            onGenerate={() => void generate()}
            onCancel={() => setMode('list')}
            onOpenProducts={onOpenProducts}
          />
        )}

        {mode === 'edit' && current && (
          <EditView
            script={current}
            productName={productName(current.productId)}
            statusLabel={STATUS_LABEL[current.status]}
            saving={saving}
            onNameChange={(name) => setCurrent({ ...current, name })}
            onSectionChange={updateSection}
            onSectionRemove={removeSection}
            onSectionAdd={addSection}
            onMove={move}
            onSave={() => void saveCurrent()}
            onBackToList={() => {
              setCurrent(null)
              setMode('list')
            }}
            dragIndex={dragIndex}
            setDragIndex={setDragIndex}
            voiceBusy={voiceBusy}
            voiceAllRunning={voiceAllRunning}
            voiceError={voiceError}
            audioUrls={audioUrls}
            activeProvider={activeProvider}
            activeVoiceId={activeVoiceId}
            activeVoiceName={activeVoiceName}
            activeVoiceModel={activeVoiceModel}
            activeVoiceLanguage={activeVoiceLanguage}
            scriptLanguage={current.language}
            onGenerateOne={(id) => void generateOne(id)}
            onGenerateAll={() => void generateAllVoice()}
            onClearVoice={(id) => void clearVoice(id)}
            onOpenSettings={onOpenSettings}
            avatarBusy={avatarBusy}
            avatarAllRunning={avatarAllRunning}
            avatarError={avatarError}
            videoUrls={videoUrls}
            avatarPhase={avatarPhase}
            activeAvatarId={activeAvatarId}
            activeAvatarName={activeAvatarName}
            activeAvatarAspect={activeAvatarAspect}
            activeAvatarResolution={activeAvatarResolution}
            scriptEstimate={scriptEstimate}
            avatarConfirmOpen={avatarConfirmOpen}
            onSetAvatarConfirmOpen={setAvatarConfirmOpen}
            onGenerateOneAvatar={(id) => void generateOneAvatar(id)}
            onGenerateAllAvatar={() => void generateAllAvatar()}
            onClearAvatar={(id) => void clearAvatar(id)}
            registerMediaRef={(id, el) => {
              if (el) mediaRefs.current.set(id, el)
              else mediaRefs.current.delete(id)
            }}
            onMediaPlay={pauseOthers}
          />
        )}

        {confirmDelete && (
          <ConfirmDelete
            script={confirmDelete}
            onCancel={() => setConfirmDelete(null)}
            onConfirm={() => void deleteScript()}
          />
        )}
      </main>
    </div>
  )
}

/* ------------------------------ List view ----------------------------- */

function ListView({
  scripts,
  loading,
  error,
  productName,
  onNew,
  onOpen,
  onDelete,
  hasProducts,
  onOpenProducts
}: {
  scripts: ScriptSummary[]
  loading: boolean
  error: string | null
  productName: (id: string) => string
  onNew: () => void
  onOpen: (id: string) => void
  onDelete: (s: ScriptSummary) => void
  hasProducts: boolean
  onOpenProducts: () => void
}): JSX.Element {
  return (
    <>
      <header className="mb-8 flex items-end justify-between">
        <div>
          <h1 className="text-[2rem] font-semibold leading-[1.13] tracking-[-0.022em]">
            Scripts
          </h1>
          <p className="mt-2 text-base text-text-secondary">
            Generate a live-selling script from one of your products.
          </p>
        </div>
        {hasProducts && (
          <button
            type="button"
            onClick={onNew}
            className="rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-bg transition-colors hover:bg-accent-hover"
          >
            New Script
          </button>
        )}
      </header>

      {error && (
        <p className="mb-6 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-text-muted">Loading…</p>
      ) : !hasProducts ? (
        <div className="flex flex-col items-center gap-4 rounded-lg border border-border-subtle bg-surface px-12 py-16 text-center">
          <p className="text-lg text-text-secondary">No products yet.</p>
          <p className="max-w-sm text-sm text-text-muted">
            Scripts are built from products. Add a product first, then come back to
            generate a script.
          </p>
          <button
            type="button"
            onClick={onOpenProducts}
            className="rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-bg transition-colors hover:bg-accent-hover"
          >
            Open Product Library
          </button>
        </div>
      ) : scripts.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-border-subtle bg-surface px-12 py-16 text-center">
          <p className="text-lg text-text-secondary">No scripts yet.</p>
          <p className="max-w-sm text-sm text-text-muted">
            Click “New Script” to generate your first live-selling script.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {scripts.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between rounded-lg border border-border bg-surface-elevated p-5"
            >
              <div>
                <h3 className="text-lg font-medium">{s.name}</h3>
                <p className="mt-1 text-sm text-text-muted">
                  {productName(s.productId)} · {s.language.toUpperCase()} ·{' '}
                  {s.sectionCount} sections
                </p>
              </div>
              <div className="flex items-center gap-3">
                <StatusChip status={s.status} />
                <button
                  type="button"
                  onClick={() => onOpen(s.id)}
                  className="rounded-md bg-surface px-4 py-2 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
                >
                  Open
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(s)}
                  className="rounded-md px-3 py-2 text-sm text-text-muted transition-colors hover:text-danger"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

/* ------------------------------- New view ----------------------------- */

function NewView({
  products,
  productId,
  setProductId,
  language,
  setLanguage,
  picked,
  toggleSection,
  toneNote,
  setToneNote,
  generating,
  error,
  onGenerate,
  onCancel
}: {
  products: ProductSummary[]
  productId: string
  setProductId: (v: string) => void
  language: AppLanguage
  setLanguage: (v: AppLanguage) => void
  picked: SectionType[]
  toggleSection: (t: SectionType) => void
  toneNote: string
  setToneNote: (v: string) => void
  generating: boolean
  error: string | null
  onGenerate: () => void
  onCancel: () => void
  onOpenProducts: () => void
}): JSX.Element {
  return (
    <>
      <header className="mb-8">
        <h1 className="text-[2rem] font-semibold leading-[1.13] tracking-[-0.022em]">
          New Script
        </h1>
        <p className="mt-2 text-base text-text-secondary">
          Pick a product and the sections you want, then generate.
        </p>
      </header>

      {error && (
        <p className="mb-6 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      {generating ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-surface-elevated px-12 py-16 text-center">
          <span className="h-2.5 w-2.5 animate-pulse rounded-pill bg-accent" aria-hidden="true" />
          <p className="text-lg text-text-secondary">Writing script…</p>
          <p className="text-sm text-text-muted">
            OpenAgentic is drafting claim-safe, spoken-style copy. This can take a
            moment.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <section className="rounded-lg border border-border bg-surface-elevated p-6">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
                  Product
                </label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="rounded-md border border-border bg-surface px-3 py-2.5 text-sm focus:border-accent focus:outline-none"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
                  Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as AppLanguage)}
                  className="rounded-md border border-border bg-surface px-3 py-2.5 text-sm focus:border-accent focus:outline-none"
                >
                  <option value="en">English</option>
                  <option value="ms">Bahasa Malaysia</option>
                </select>
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-border bg-surface-elevated p-6">
            <h3 className="mb-1 text-sm font-semibold uppercase tracking-[0.04em] text-text-muted">
              Sections
            </h3>
            <p className="mb-4 text-xs text-text-muted">
              Tap to include or remove. They’ll be written in this order.
            </p>
            <div className="flex flex-wrap gap-2">
              {SECTION_TYPES.map((s) => {
                const on = picked.includes(s.type)
                return (
                  <button
                    key={s.type}
                    type="button"
                    onClick={() => toggleSection(s.type)}
                    className={`rounded-pill px-3.5 py-1.5 text-sm transition-colors ${
                      on
                        ? 'bg-accent text-bg'
                        : 'bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary'
                    }`}
                  >
                    {s.label}
                  </button>
                )
              })}
            </div>
          </section>

          <section className="rounded-lg border border-border bg-surface-elevated p-6">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
                Tone note (optional)
              </label>
              <textarea
                value={toneNote}
                rows={2}
                placeholder="e.g. Extra warm and friendly; mention the Raya promo."
                onChange={(e) => setToneNote(e.target.value)}
                className="w-full resize-y rounded-md border border-border bg-surface px-3 py-2.5 text-sm text-text-primary placeholder:text-text-faint focus:border-accent focus:outline-none"
              />
            </div>
          </section>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-md bg-surface-elevated px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onGenerate}
              className="rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-bg transition-colors hover:bg-accent-hover"
            >
              Generate Script
            </button>
          </div>
        </div>
      )}
    </>
  )
}

/* ------------------------------ Edit view ----------------------------- */

function EditView({
  script,
  productName,
  statusLabel,
  saving,
  onNameChange,
  onSectionChange,
  onSectionRemove,
  onSectionAdd,
  onMove,
  onSave,
  onBackToList,
  dragIndex,
  setDragIndex,
  voiceBusy,
  voiceAllRunning,
  voiceError,
  audioUrls,
  activeProvider,
  activeVoiceId,
  activeVoiceName,
  activeVoiceModel,
  activeVoiceLanguage,
  scriptLanguage,
  onGenerateOne,
  onGenerateAll,
  onClearVoice,
  onOpenSettings,
  avatarBusy,
  avatarAllRunning,
  avatarError,
  videoUrls,
  avatarPhase,
  activeAvatarId,
  activeAvatarName,
  activeAvatarAspect,
  activeAvatarResolution,
  scriptEstimate,
  avatarConfirmOpen,
  onSetAvatarConfirmOpen,
  onGenerateOneAvatar,
  onGenerateAllAvatar,
  onClearAvatar,
  registerMediaRef,
  onMediaPlay
}: {
  script: Script
  productName: string
  statusLabel: string
  saving: boolean
  onNameChange: (name: string) => void
  onSectionChange: (index: number, patch: Partial<ScriptSection>) => void
  onSectionRemove: (index: number) => void
  onSectionAdd: (type: SectionType) => void
  onMove: (from: number, to: number) => void
  onSave: () => void
  onBackToList: () => void
  dragIndex: number | null
  setDragIndex: (i: number | null) => void
  voiceBusy: Set<string>
  voiceAllRunning: boolean
  voiceError: string | null
  audioUrls: Record<string, string | null>
  activeProvider: VoiceProvider
  activeVoiceId: string
  activeVoiceName: string
  activeVoiceModel: string
  activeVoiceLanguage: string | undefined
  scriptLanguage: AppLanguage
  onGenerateOne: (sectionId: string) => void
  onGenerateAll: () => void
  onClearVoice: (sectionId: string) => void
  onOpenSettings: () => void
  avatarBusy: Set<string>
  avatarAllRunning: boolean
  avatarError: string | null
  videoUrls: Record<string, string | null>
  avatarPhase: Record<string, AvatarProgressEvent['phase'] | null>
  activeAvatarId: string
  activeAvatarName: string
  activeAvatarAspect: AvatarAspectRatio
  activeAvatarResolution: AvatarResolution
  scriptEstimate: ScriptCostEstimate | null
  avatarConfirmOpen: boolean
  onSetAvatarConfirmOpen: (v: boolean) => void
  onGenerateOneAvatar: (sectionId: string) => void
  onGenerateAllAvatar: () => void
  onClearAvatar: (sectionId: string) => void
  registerMediaRef: (sectionId: string, el: HTMLMediaElement | null) => void
  onMediaPlay: (sectionId: string) => void
}): JSX.Element {
  const [addType, setAddType] = useState<SectionType>('benefit')

  const mismatch = buildMismatch({
    scriptLanguage: scriptLanguage ?? script.language,
    provider: activeProvider,
    voiceId: activeVoiceId,
    voiceLanguage: activeVoiceLanguage
  })
  const providerLabel = activeProvider === 'elevenlabs' ? 'ElevenLabs' : 'WaveSpeed'
  const voiceLabel =
    activeProvider === 'elevenlabs'
      ? activeVoiceName || activeVoiceId || '(no voice selected)'
      : 'WaveSpeed (TBD)'
  const anyVoiceBusy = voiceBusy.size > 0 || voiceAllRunning
  const sectionTextEmpty = script.sections.every(
    (s) => (s.spokenText ?? '').trim().length === 0
  )

  // Avatar metadata (Phase 1.5).
  const avatarLabel = activeAvatarName || activeAvatarId || '(no avatar selected)'
  const anyAvatarBusy = avatarBusy.size > 0 || avatarAllRunning
  const allVoiceReady = script.sections.every((s) => s.voice?.status === 'ready')
  const allAvatarReady = script.sections.every((s) => s.avatar?.status === 'ready')
  const allBusy = anyVoiceBusy || anyAvatarBusy
  const avatarReadySections = script.sections.filter((s) => s.voice?.status === 'ready')
  const avatarEstimate = scriptEstimate
  const avatarEstimateFormatted = avatarEstimate
    ? `≈ $${avatarEstimate.totalUsd.toFixed(2)}${avatarEstimate.hasApproximations ? '*' : ''}`
    : '…'
  const noAvatarSelected = !activeAvatarId || activeAvatarId.trim().length === 0

  return (
    <>
      <button
        type="button"
        onClick={onBackToList}
        className="mb-5 text-sm text-text-muted transition-colors hover:text-text-primary"
      >
        ← All scripts
      </button>

      <header className="mb-6 flex items-start justify-between gap-4">
        <div className="flex-1">
          <input
            value={script.name}
            onChange={(e) => onNameChange(e.target.value)}
            className="w-full rounded-md border border-transparent bg-transparent text-[2rem] font-semibold leading-[1.13] tracking-[-0.022em] text-text-primary hover:border-border focus:border-accent focus:outline-none"
          />
          <p className="mt-2 text-sm text-text-muted">
            {productName} · {script.language.toUpperCase()}
          </p>
        </div>
        <StatusChip status={script.status} label={statusLabel} />
      </header>

      {/* Voice mismatch warning (E3) */}
      {mismatch && (
        <div
          className={`mb-4 flex items-start justify-between gap-4 rounded-lg border p-4 ${
            mismatch.level === 'warn'
              ? 'border-danger/40 bg-danger/10 text-danger'
              : 'border-accent/40 bg-accent/10 text-accent'
          }`}
        >
          <p className="text-sm">{mismatch.text}</p>
          <button
            type="button"
            onClick={onOpenSettings}
            className="shrink-0 rounded-md border border-current px-3 py-1 text-xs font-medium transition-colors hover:bg-current/10"
          >
            Change voice
          </button>
        </div>
      )}

      {/* Voice generation toolbar (E2) */}
      <div className="mb-4 flex items-center justify-between gap-4 rounded-lg border border-border bg-surface-elevated p-4">
        <div className="text-sm text-text-muted">
          Voice:{' '}
          <span className="text-text-secondary">{voiceLabel}</span> ·{' '}
          <span className="text-text-secondary">{providerLabel}</span> ·{' '}
          <span className="text-text-secondary">{activeVoiceModel}</span>
        </div>
        <button
          type="button"
          disabled={allBusy || script.sections.length === 0 || sectionTextEmpty}
          onClick={onGenerateAll}
          title={
            mismatch?.level === 'warn'
              ? `${mismatch.text} (You can still generate.)`
              : 'Generate spoken audio for every section, one after another.'
          }
          className={`rounded-md px-5 py-2.5 text-sm font-medium transition-colors disabled:opacity-50 ${
            allVoiceReady
              ? 'bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary'
              : 'bg-accent text-bg hover:bg-accent-hover'
          }`}
        >
          {voiceAllRunning ? 'Generating voice…' : 'Generate Voice for All Sections'}
        </button>
      </div>

      {voiceError && (
        <p className="mb-4 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {voiceError}
        </p>
      )}

      {/* Avatar generation toolbar (Phase 1.5) */}
      <div className="mb-4 flex items-center justify-between gap-4 rounded-lg border border-border bg-surface-elevated p-4">
        <div className="text-sm text-text-muted">
          Avatar:{' '}
          <span className="text-text-secondary">{avatarLabel}</span> ·{' '}
          <span className="text-text-secondary">{activeAvatarAspect}</span> ·{' '}
          <span className="text-text-secondary">{activeAvatarResolution}</span>
        </div>
        <div className="flex items-center gap-3">
          {avatarEstimate && (
            <span className={`text-xs ${avatarEstimate.hasApproximations ? 'text-text-muted' : 'text-text-secondary'}`}>
              {avatarEstimateFormatted}
              {avatarEstimate.hasApproximations && ' (est.)'}
            </span>
          )}
          <button
            type="button"
            disabled={allBusy || !allVoiceReady || noAvatarSelected || avatarReadySections.length === 0}
            onClick={() => onSetAvatarConfirmOpen(true)}
            title={
              noAvatarSelected
                ? 'Pick a HeyGen avatar in Settings (Avatar group) first.'
                : !allVoiceReady
                  ? 'Generate voice for all sections first.'
                  : `Generate avatar for ${avatarReadySections.length} voice-ready section(s).`
            }
            className={`rounded-md px-5 py-2.5 text-sm font-medium transition-colors disabled:opacity-50 ${
              allVoiceReady && !allAvatarReady && !noAvatarSelected
                ? 'bg-accent text-bg hover:bg-accent-hover'
                : 'bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary'
            }`}
          >
            {avatarAllRunning
              ? 'Generating avatars…'
              : `Generate Avatar for All Sections${avatarEstimate ? ` (${avatarEstimateFormatted})` : ''}`}
          </button>
        </div>
      </div>

      {avatarError && (
        <p className="mb-4 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {avatarError}
        </p>
      )}

      {/* Avatar confirmation modal (E3) */}
      {avatarConfirmOpen && avatarEstimate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-bg/60">
          <div className="w-[380px] rounded-lg border border-border bg-surface-elevated p-6 shadow-lg">
            <h3 className="mb-4 text-lg font-medium text-text-primary">
              Generate avatars for {avatarReadySections.length} section
              {avatarReadySections.length !== 1 ? 's' : ''}
            </h3>
            <div className="mb-4 flex flex-col gap-2 text-sm text-text-secondary">
              <p>
                Estimated cost: <span className="font-medium text-accent">{avatarEstimateFormatted}</span>
              </p>
              <p>
                Avatar: <span className="text-text-primary">{avatarLabel}</span>
              </p>
              <p>
                {activeAvatarResolution} · {activeAvatarAspect} · MP4
              </p>
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => onSetAvatarConfirmOpen(false)}
                className="rounded-md bg-surface px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onGenerateAllAvatar}
                className="rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-bg transition-colors hover:bg-accent-hover"
              >
                Generate
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {script.sections.map((section, index) => (
          <div
            key={section.id}
            draggable
            onDragStart={() => setDragIndex(index)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragIndex !== null && dragIndex !== index) onMove(dragIndex, index)
              setDragIndex(null)
            }}
            className="rounded-lg border border-border bg-surface-elevated p-5"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="rounded-pill bg-surface px-2.5 py-0.5 text-xs font-medium uppercase tracking-[0.04em] text-accent">
                {section.type}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onMove(index, index - 1)}
                  disabled={index === 0}
                  aria-label="Move up"
                  className="rounded-md px-2 py-1 text-text-muted transition-colors hover:text-text-primary disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => onMove(index, index + 1)}
                  disabled={index === script.sections.length - 1}
                  aria-label="Move down"
                  className="rounded-md px-2 py-1 text-text-muted transition-colors hover:text-text-primary disabled:opacity-30"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => onSectionRemove(index)}
                  aria-label="Remove section"
                  className="rounded-md px-2 py-1 text-text-muted transition-colors hover:text-danger"
                >
                  ✕
                </button>
              </div>
            </div>

            <input
              value={section.title}
              onChange={(e) => onSectionChange(index, { title: e.target.value })}
              placeholder="Section title"
              className="mb-2 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm font-medium text-text-primary focus:border-accent focus:outline-none"
            />
            <textarea
              value={section.spokenText}
              onChange={(e) => onSectionChange(index, { spokenText: e.target.value })}
              rows={4}
              placeholder="What the host says…"
              className="w-full resize-y rounded-md border border-border bg-surface px-3 py-2.5 text-sm text-text-primary placeholder:text-text-faint focus:border-accent focus:outline-none"
            />
            <input
              value={section.visualCue ?? ''}
              onChange={(e) => onSectionChange(index, { visualCue: e.target.value })}
              placeholder="Visual cue (optional) — e.g. show texture close-up"
              className="mt-2 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-text-secondary placeholder:text-text-faint focus:border-accent focus:outline-none"
            />

            {/* Per-section voice controls (E1) */}
            <SectionVoiceRow
              section={section}
              busy={voiceBusy.has(section.id) || voiceAllRunning}
              audioUrl={audioUrls[section.id] ?? null}
              mismatch={mismatch}
              onGenerate={() => onGenerateOne(section.id)}
              onClear={() => onClearVoice(section.id)}
              registerMediaRef={(el) => registerMediaRef(section.id, el)}
              onPlay={() => onMediaPlay(section.id)}
            />
            {/* Per-section avatar controls (Phase 1.5 — G1) */}
            <SectionAvatarRow
              section={section}
              busy={avatarBusy.has(section.id) || avatarAllRunning}
              videoUrl={videoUrls[section.id] ?? null}
              livePhase={avatarPhase[section.id] ?? null}
              avatarName={activeAvatarName}
              avatarAspect={activeAvatarAspect}
              avatarResolution={activeAvatarResolution}
              sectionEstimate={
                scriptEstimate?.sections.find((r) => r.sectionId === section.id)?.estimate ?? null
              }
              noAvatarSelected={noAvatarSelected}
              onGenerate={() => onGenerateOneAvatar(section.id)}
              onClear={() => onClearAvatar(section.id)}
              onOpenSettings={onOpenSettings}
              registerMediaRef={(el) => registerMediaRef(section.id, el)}
              onPlay={() => onMediaPlay(section.id)}
            />
          </div>
        ))}
      </div>

      <div className="mt-5 flex items-center gap-2">
        <select
          value={addType}
          onChange={(e) => setAddType(e.target.value as SectionType)}
          className="rounded-md border border-border bg-surface px-3 py-2 text-sm focus:border-accent focus:outline-none"
        >
          {SECTION_TYPES.map((s) => (
            <option key={s.type} value={s.type}>
              {s.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => onSectionAdd(addType)}
          className="rounded-md bg-surface px-4 py-2 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
        >
          Add section
        </button>
      </div>

      <div className="sticky bottom-0 mt-8 flex justify-end gap-3 border-t border-border bg-bg py-5">
        {/*
          Phase 1.4 — single-primary rule: 'Generate Voice for All Sections' is
          the next pipeline action and gets the gold primary. 'Save script'
          downgrades to a neutral surface button (still always available).
        */}
        <button
          type="button"
          disabled={saving}
          onClick={onSave}
          className="rounded-md bg-surface px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save script'}
        </button>
      </div>
    </>
  )
}

/* ------------------------------ Voice row ---------------------------- */

function SectionVoiceRow({
  section,
  busy,
  audioUrl,
  mismatch,
  onGenerate,
  onClear,
  registerMediaRef,
  onPlay
}: {
  section: ScriptSection
  busy: boolean
  audioUrl: string | null
  mismatch: VoiceMismatch | null
  onGenerate: () => void
  onClear: () => void
  registerMediaRef: (el: HTMLMediaElement | null) => void
  onPlay: () => void
}): JSX.Element {
  const voice: SectionVoice = section.voice
  const status = busy ? 'generating' : voice.status

  const sectionEmpty = (section.spokenText ?? '').trim().length === 0

  let chipClass = 'bg-surface text-text-muted'
  let chipLabel = 'No voice'
  if (status === 'generating') {
    chipClass = 'bg-accent/15 text-accent'
    chipLabel = 'Generating…'
  } else if (status === 'ready') {
    chipClass = 'bg-status-ready/15 text-status-ready'
    chipLabel = 'Ready'
  } else if (status === 'error') {
    chipClass = 'bg-danger/15 text-danger'
    chipLabel = 'Error'
  }

  const tooltip =
    mismatch?.level === 'warn'
      ? `${mismatch.text} (You can still generate.)`
      : status === 'error' && voice.error
        ? voice.error
        : sectionEmpty
          ? 'Add some spoken text first.'
          : 'Generate spoken audio for this section.'

  return (
    <div className="mt-3 flex flex-col gap-2 rounded-md border border-border-subtle bg-surface px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span
          className={`shrink-0 rounded-pill px-2.5 py-0.5 text-xs font-medium ${chipClass}`}
        >
          {chipLabel}
        </span>
        <div className="flex items-center gap-2">
          {status === 'ready' && audioUrl && (
            <audio
              src={audioUrl}
              ref={(el) => registerMediaRef(el)}
              onPlay={onPlay}
              controls
              preload="none"
              className="h-8"
            />
          )}
          {status !== 'ready' && (
            <button
              type="button"
              disabled={busy || sectionEmpty}
              onClick={onGenerate}
              title={tooltip}
              className="rounded-md bg-surface-elevated px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
            >
              {busy ? 'Generating…' : 'Generate Voice'}
            </button>
          )}
          {status === 'ready' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={onGenerate}
                title={tooltip}
                className="rounded-md bg-surface-elevated px-3 py-1.5 text-xs text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
              >
                Regenerate
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onClear}
                className="rounded-md px-2 py-1.5 text-xs text-text-muted transition-colors hover:text-danger disabled:opacity-50"
              >
                Clear
              </button>
            </>
          )}
        </div>
      </div>
      {status === 'ready' && (
        <p className="text-xs text-text-muted">
          {voice.voice || '(default)'} ·{' '}
          {voice.provider === 'elevenlabs' ? 'ElevenLabs' : 'WaveSpeed'} · {voice.model || 'eleven_multilingual_v2'} · {voice.format}
        </p>
      )}
      {status === 'error' && voice.error && (
        <p className="text-xs text-danger">{voice.error}</p>
      )}
    </div>
  )
}

/* ----------------------------- Avatar row ---------------------------- */

/** Live-phase label used while a section's avatar is being generated. */
function avatarPhaseLabel(phase: AvatarProgressEvent['phase'] | null): string {
  if (phase === 'uploading') return 'Uploading audio…'
  if (phase === 'submitted' || phase === 'rendering') return 'Rendering…'
  if (phase === 'downloading') return 'Downloading…'
  return 'Generating…'
}

function SectionAvatarRow({
  section,
  busy,
  videoUrl,
  livePhase,
  avatarName,
  avatarAspect,
  avatarResolution,
  sectionEstimate,
  noAvatarSelected,
  onGenerate,
  onClear,
  onOpenSettings,
  registerMediaRef,
  onPlay
}: {
  section: ScriptSection
  busy: boolean
  videoUrl: string | null
  livePhase: AvatarProgressEvent['phase'] | null
  avatarName: string
  avatarAspect: AvatarAspectRatio
  avatarResolution: AvatarResolution
  sectionEstimate: CostEstimate | null
  noAvatarSelected: boolean
  onGenerate: () => void
  onClear: () => void
  onOpenSettings: () => void
  registerMediaRef: (el: HTMLMediaElement | null) => void
  onPlay: () => void
}): JSX.Element {
  const avatar: SectionAvatar = section.avatar
  const voiceReady = section.voice?.status === 'ready'
  // Normalize live phase to a display status.
  const displayStatus: string = busy ? (livePhase ?? 'uploading') : avatar.status

  let chipClass = 'bg-surface text-text-muted'
  let chipLabel = 'No avatar'
  if (displayStatus === 'uploading' || displayStatus === 'submitted' || displayStatus === 'rendering' || displayStatus === 'downloading') {
    chipClass = 'bg-accent/15 text-accent'
    chipLabel = avatarPhaseLabel(typeof displayStatus === 'string' && ['uploading','submitted','rendering','downloading'].includes(displayStatus) ? displayStatus as AvatarProgressEvent['phase'] : null)
  } else if (displayStatus === 'ready') {
    chipClass = 'bg-status-ready/15 text-status-ready'
    chipLabel = 'Ready'
  } else if (displayStatus === 'error') {
    chipClass = 'bg-danger/15 text-danger'
    chipLabel = 'Error'
  }

  const tooltip = !voiceReady
    ? 'Generate voice for this section first.'
    : noAvatarSelected
      ? 'Pick a HeyGen avatar in Settings (Avatar group) first.'
      : 'Generate avatar for this section.'

  const estimateLabel = sectionEstimate
    ? `≈ $${sectionEstimate.totalUsd.toFixed(2)}${sectionEstimate.confidence === 'approximate' ? '*' : ''} (${sectionEstimate.avatarType === 'unknown' ? 'Avatar' : sectionEstimate.avatarType === 'photo_avatar' ? 'Photo Avatar' : sectionEstimate.avatarType === 'digital_twin' ? 'Digital Twin' : 'Studio Avatar'} · ${Math.round(sectionEstimate.seconds)} sec · ${sectionEstimate.resolution})`
    : null

  const inFlight = displayStatus !== 'none' && displayStatus !== 'ready' && displayStatus !== 'error'

  return (
    <div className="mt-2 flex flex-col gap-2 rounded-md border border-border-subtle bg-surface px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span
          className={`shrink-0 rounded-pill px-2.5 py-0.5 text-xs font-medium ${chipClass}`}
        >
          {chipLabel}
        </span>
        <div className="flex items-center gap-2">
          {displayStatus === 'ready' && videoUrl && (
            <video
              src={videoUrl}
              ref={(el) => registerMediaRef(el)}
              onPlay={onPlay}
              controls
              preload="none"
              className="h-24"
            />
          )}
          {(displayStatus === 'none' || displayStatus === 'error') && (
            <button
              type="button"
              disabled={!voiceReady || noAvatarSelected}
              onClick={onGenerate}
              title={tooltip}
              className="rounded-md bg-surface-elevated px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
            >
              Generate Avatar
            </button>
          )}
          {inFlight && (
            <span className="text-xs text-accent">{chipLabel}</span>
          )}
          {displayStatus === 'ready' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={onGenerate}
                className="rounded-md bg-surface-elevated px-3 py-1.5 text-xs text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
              >
                Regenerate
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onClear}
                className="rounded-md px-2 py-1.5 text-xs text-text-muted transition-colors hover:text-danger disabled:opacity-50"
              >
                Clear
              </button>
            </>
          )}
        </div>
      </div>
      {/* Inline cost estimate shown when not yet generated */}
      {(displayStatus === 'none' || displayStatus === 'error') && estimateLabel && (
        <p className="text-xs text-text-muted">{estimateLabel}</p>
      )}
      {/* Metadata line when ready */}
      {displayStatus === 'ready' && (
        <p className="text-xs text-text-muted">
          {avatar.avatarName || avatar.avatarId || '(unknown)'} ·{' '}
          {avatar.engineUsed === 'avatar_v' ? 'Avatar V' : avatar.engineUsed === 'avatar_iv' ? 'Avatar IV' : avatar.engineUsed ?? '—'} ·{' '}
          {avatar.aspectRatio} · {avatar.resolution} · mp4
        </p>
      )}
      {displayStatus === 'error' && avatar.error && (
        <p className="text-xs text-danger">{avatar.error}</p>
      )}
      {/* Choose-avatar link when no avatar selected */}
      {noAvatarSelected && displayStatus !== 'ready' && (
        <button
          type="button"
          onClick={onOpenSettings}
          className="self-start text-xs text-accent hover:underline"
        >
          Choose avatar in Settings
        </button>
      )}
    </div>
  )
}

/* ------------------------------ Status chip --------------------------- */

function StatusChip({
  status,
  label
}: {
  status: Script['status']
  label?: string
}): JSX.Element {
  const text =
    label ??
    ({
      draft: 'Draft',
      generated: 'Generated',
      voice_ready: 'Voice Ready',
      avatar_ready: 'Avatar Ready',
      live_ready: 'Ready to Go Live'
    } as Record<Script['status'], string>)[status]

  // Generated+ uses gold; draft is muted.
  const cls =
    status === 'draft'
      ? 'bg-surface text-text-muted'
      : 'bg-accent/15 text-accent'

  return (
    <span className={`shrink-0 rounded-pill px-3 py-1 text-xs font-medium ${cls}`}>
      {text}
    </span>
  )
}

/* --------------------------- Delete confirm -------------------------- */

function ConfirmDelete({
  script,
  onCancel,
  onConfirm
}: {
  script: ScriptSummary
  onCancel: () => void
  onConfirm: () => void
}): JSX.Element {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 px-6">
      <div className="w-full max-w-md rounded-lg border border-border bg-surface-hover p-6 shadow-[0_0_40px_rgba(0,0,0,0.5)]">
        <h3 className="text-lg font-medium">Delete this script?</h3>
        <p className="mt-2 text-sm text-text-secondary">
          "{script.name}" will be permanently removed. This can't be undone.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md bg-surface-elevated px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-md bg-danger px-5 py-2.5 text-sm font-medium text-bg transition-colors hover:opacity-90"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}


export default ScriptEditor
