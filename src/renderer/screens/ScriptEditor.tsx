import { useEffect, useState } from 'react'
import PipelineStepper from '../components/PipelineStepper'
import type {
  AppLanguage,
  ProductSummary,
  Script,
  ScriptSection,
  ScriptSummary,
  SectionType
} from '../../../types'

interface ScriptEditorProps {
  onBack: () => void
  onOpenProducts: () => void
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

function ScriptEditor({ onBack, onOpenProducts }: ScriptEditorProps): JSX.Element {
  const [mode, setMode] = useState<Mode>('list')
  const [scripts, setScripts] = useState<ScriptSummary[]>([])
  const [products, setProducts] = useState<ProductSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)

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

  async function refresh(): Promise<void> {
    setLoading(true)
    try {
      const [s, p] = await Promise.all([
        window.av5.scripts.list(),
        window.av5.products.list()
      ])
      setScripts(s)
      setProducts(p)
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

  function startNew(): void {
    setGenError(null)
    setProductId(products[0]?.id ?? '')
    setLanguage('en')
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
      await refresh()
    } catch (error) {
      setGenError(error instanceof Error ? error.message : 'Could not generate the script.')
    } finally {
      setGenerating(false)
    }
  }

  async function openScript(id: string): Promise<void> {
    try {
      const script = await window.av5.scripts.get(id)
      if (script) {
        setCurrent(script)
        setMode('edit')
      }
    } catch {
      setListError('Could not open that script.')
    }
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

  async function deleteScript(id: string): Promise<void> {
    try {
      await window.av5.scripts.delete(id)
      if (current?.id === id) {
        setCurrent(null)
        setMode('list')
      }
      await refresh()
    } catch {
      setListError('Could not delete that script.')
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
      order: current.sections.length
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
          <PipelineStepper active="script" onProductClick={onOpenProducts} />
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
            onDelete={(id) => void deleteScript(id)}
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
  onDelete: (id: string) => void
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
                  onClick={() => onDelete(s.id)}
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
  setDragIndex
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
}): JSX.Element {
  const [addType, setAddType] = useState<SectionType>('benefit')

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
        <button
          type="button"
          disabled={saving}
          onClick={onSave}
          className="rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-bg transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save script'}
        </button>
      </div>
    </>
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

export default ScriptEditor
