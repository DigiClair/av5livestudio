import { useEffect, useState } from 'react'
import PipelineStepper from '../components/PipelineStepper'
import type {
  Product,
  ProductInput,
  ProductSummary,
  StockStatus
} from '../../../types'

interface ProductLibraryProps {
  onBack: () => void
  onOpenScripts?: () => void
}

const STOCK_OPTIONS: ReadonlyArray<{ value: StockStatus; label: string }> = [
  { value: 'in_stock', label: 'In stock' },
  { value: 'low_stock', label: 'Low stock' },
  { value: 'out_of_stock', label: 'Out of stock' },
  { value: 'preorder', label: 'Pre-order' }
]

/** A blank draft for the "Add Product" flow. */
function emptyDraft(): ProductInput {
  return {
    brand: 'Avenys',
    name: '',
    category: 'skincare',
    sellingPoints: [],
    proofPoints: [],
    ingredientHighlights: [],
    claimAllowed: [],
    claimBlocked: [],
    images: [],
    videos: []
  }
}

function ProductLibrary({ onBack, onOpenScripts }: ProductLibraryProps): JSX.Element {
  const [items, setItems] = useState<ProductSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)

  // Editor state: null = closed; otherwise the draft being edited/created.
  const [draft, setDraft] = useState<ProductInput | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Delete confirmation target.
  const [confirmDelete, setConfirmDelete] = useState<ProductSummary | null>(null)

  async function refresh(): Promise<void> {
    setLoading(true)
    try {
      setItems(await window.av5.products.list())
      setListError(null)
    } catch {
      setListError('Could not load your products.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  function openCreate(): void {
    setFormError(null)
    setDraft(emptyDraft())
  }

  async function openEdit(id: string): Promise<void> {
    setFormError(null)
    try {
      const product = await window.av5.products.get(id)
      if (product) setDraft(product)
    } catch {
      setListError('Could not open that product.')
    }
  }

  async function save(): Promise<void> {
    if (!draft) return
    if (!draft.name || draft.name.trim().length === 0) {
      setFormError('Please enter a product name before saving.')
      return
    }
    setSaving(true)
    try {
      await window.av5.products.save(draft)
      setDraft(null)
      await refresh()
    } catch {
      setFormError('Could not save this product. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function doDelete(): Promise<void> {
    if (!confirmDelete) return
    try {
      await window.av5.products.delete(confirmDelete.id)
      setConfirmDelete(null)
      await refresh()
    } catch {
      setListError('Could not delete that product.')
      setConfirmDelete(null)
    }
  }

  return (
    <div className="flex h-full flex-col bg-bg text-text-primary">
      {/* Chrome */}
      <div className="flex items-center justify-between border-b border-border-subtle pr-10">
        <div className="flex-1">
          <PipelineStepper active="product" completed={[]} onScriptClick={onOpenScripts} />
        </div>
        <button
          type="button"
          onClick={onBack}
          className="rounded-md bg-surface-elevated px-4 py-2 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
        >
          ← Home
        </button>
      </div>

      <main className="mx-auto w-full max-w-[1200px] flex-1 overflow-y-auto px-10 py-12">
        <header className="mb-8 flex items-end justify-between">
          <div>
            <h1 className="text-[2rem] font-semibold leading-[1.13] tracking-[-0.022em]">
              Product Library
            </h1>
            <p className="mt-2 text-base text-text-secondary">
              Your Avenys skincare products. The script is built from these.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-bg transition-colors hover:bg-accent-hover"
          >
            Add Product
          </button>
        </header>

        {listError && (
          <p className="mb-6 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
            {listError}
          </p>
        )}

        {loading ? (
          <p className="text-sm text-text-muted">Loading…</p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-lg border border-border-subtle bg-surface px-12 py-16 text-center">
            <p className="text-lg text-text-secondary">No products yet.</p>
            <p className="max-w-sm text-sm text-text-muted">
              Add your first Avenys skincare product to start building scripts.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                onEdit={() => void openEdit(p.id)}
                onDelete={() => setConfirmDelete(p)}
              />
            ))}
          </div>
        )}
      </main>

      {draft && (
        <ProductEditor
          draft={draft}
          setDraft={setDraft}
          onCancel={() => setDraft(null)}
          onSave={() => void save()}
          saving={saving}
          error={formError}
        />
      )}

      {confirmDelete && (
        <ConfirmDelete
          product={confirmDelete}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => void doDelete()}
        />
      )}
    </div>
  )
}

/* ------------------------------- Card -------------------------------- */

function ProductCard({
  product,
  onEdit,
  onDelete
}: {
  product: ProductSummary
  onEdit: () => void
  onDelete: () => void
}): JSX.Element {
  return (
    <div className="flex flex-col justify-between rounded-lg border border-border bg-surface-elevated p-6">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
              {product.brand || 'Avenys'}
            </p>
            <h3 className="mt-1 text-lg font-medium text-text-primary">
              {product.name}
            </h3>
          </div>
          {product.hasClaimGuidance && (
            <span className="shrink-0 rounded-pill bg-status-ready/15 px-2.5 py-0.5 text-xs font-medium text-status-ready">
              Claim-safe
            </span>
          )}
        </div>
        <div className="mt-3 flex items-center gap-2 font-mono text-sm text-text-secondary">
          {product.promoPrice ? (
            <>
              <span className="text-accent">{product.promoPrice}</span>
              <span className="text-text-faint line-through">{product.price}</span>
            </>
          ) : (
            <span>{product.price || '—'}</span>
          )}
        </div>
      </div>
      <div className="mt-5 flex gap-2">
        <button
          type="button"
          onClick={onEdit}
          className="rounded-md bg-surface px-4 py-2 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="rounded-md px-3 py-2 text-sm text-text-muted transition-colors hover:text-danger"
        >
          Delete
        </button>
      </div>
    </div>
  )
}

/* ------------------------------ Editor ------------------------------- */

function ProductEditor({
  draft,
  setDraft,
  onCancel,
  onSave,
  saving,
  error
}: {
  draft: ProductInput
  setDraft: (d: ProductInput) => void
  onCancel: () => void
  onSave: () => void
  saving: boolean
  error: string | null
}): JSX.Element {
  const set = <K extends keyof ProductInput>(key: K, value: ProductInput[K]): void =>
    setDraft({ ...draft, [key]: value })

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
      <div className="flex h-full w-full max-w-[640px] flex-col bg-surface shadow-[0_0_40px_rgba(0,0,0,0.5)]">
        <div className="flex items-center justify-between border-b border-border px-8 py-5">
          <h2 className="text-xl font-medium">
            {draft.id ? 'Edit product' : 'Add product'}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md px-3 py-1.5 text-sm text-text-muted transition-colors hover:text-text-primary"
          >
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-8 py-6">
          {error && (
            <p className="mb-5 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}

          {/* BASICS */}
          <EditorSection title="Basics">
            <Field label="Product name (required)">
              <TextInput
                value={draft.name ?? ''}
                onChange={(v) => set('name', v)}
                placeholder="e.g. Avenys Vitalicia Renewal Serum"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Brand">
                <TextInput value={draft.brand ?? ''} onChange={(v) => set('brand', v)} />
              </Field>
              <Field label="Short name">
                <TextInput
                  value={draft.shortName ?? ''}
                  onChange={(v) => set('shortName', v)}
                  placeholder="e.g. Renewal Serum"
                />
              </Field>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Price">
                <TextInput
                  value={draft.price ?? ''}
                  onChange={(v) => set('price', v)}
                  placeholder="RM 189"
                />
              </Field>
              <Field label="Promo price">
                <TextInput
                  value={draft.promoPrice ?? ''}
                  onChange={(v) => set('promoPrice', v)}
                  placeholder="RM 149"
                />
              </Field>
              <Field label="Stock">
                <select
                  value={draft.stockStatus ?? ''}
                  onChange={(e) =>
                    set('stockStatus', (e.target.value || undefined) as StockStatus | undefined)
                  }
                  className="w-full rounded-md border border-border bg-surface px-3 py-2.5 text-sm focus:border-accent focus:outline-none"
                >
                  <option value="">—</option>
                  {STOCK_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </EditorSection>

          {/* SELLING */}
          <EditorSection title="Selling">
            <ListInput
              label="Selling points"
              items={draft.sellingPoints ?? []}
              onChange={(v) => set('sellingPoints', v)}
              placeholder="Add a selling point and press Enter"
            />
            <ListInput
              label="Proof points"
              items={draft.proofPoints ?? []}
              onChange={(v) => set('proofPoints', v)}
              placeholder="e.g. Clinically tested, 28-day result"
            />
          </EditorSection>

          {/* SKINCARE DETAILS */}
          <EditorSection title="Skincare details">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Skin type">
                <TextInput
                  value={draft.skinType ?? ''}
                  onChange={(v) => set('skinType', v)}
                  placeholder="e.g. Dry, sensitive"
                />
              </Field>
              <Field label="Routine step">
                <TextInput
                  value={draft.routineStep ?? ''}
                  onChange={(v) => set('routineStep', v)}
                  placeholder="e.g. After cleansing, before moisturiser"
                />
              </Field>
            </div>
            <ListInput
              label="Ingredient highlights"
              items={draft.ingredientHighlights ?? []}
              onChange={(v) => set('ingredientHighlights', v)}
              placeholder="e.g. Niacinamide 5%"
            />
            <Field label="Texture">
              <TextInput
                value={draft.texture ?? ''}
                onChange={(v) => set('texture', v)}
                placeholder="e.g. Lightweight gel"
              />
            </Field>
            <Field label="How to use">
              <TextArea value={draft.howToUse ?? ''} onChange={(v) => set('howToUse', v)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Who should use">
                <TextArea
                  value={draft.whoShouldUse ?? ''}
                  onChange={(v) => set('whoShouldUse', v)}
                />
              </Field>
              <Field label="Who should avoid">
                <TextArea
                  value={draft.whoShouldAvoid ?? ''}
                  onChange={(v) => set('whoShouldAvoid', v)}
                />
              </Field>
            </div>
          </EditorSection>

          {/* CLAIM SAFETY — visually distinct (brand/legal critical) */}
          <section className="mb-6 rounded-lg border-2 border-accent-muted bg-accent/5 p-5">
            <div className="mb-1 flex items-center gap-2">
              <h3 className="text-sm font-semibold uppercase tracking-[0.04em] text-accent">
                Claim Safety
              </h3>
            </div>
            <p className="mb-4 text-xs text-text-muted">
              Brand & legal critical. The script may use allowed claims and must
              never make blocked claims.
            </p>
            <ListInput
              label="Allowed claims"
              items={draft.claimAllowed ?? []}
              onChange={(v) => set('claimAllowed', v)}
              placeholder="e.g. Helps skin feel hydrated"
              accent="ready"
            />
            <ListInput
              label="Blocked claims"
              items={draft.claimBlocked ?? []}
              onChange={(v) => set('claimBlocked', v)}
              placeholder="e.g. Cures acne"
              accent="danger"
            />
            <Field label="Disclaimer">
              <TextArea
                value={draft.disclaimer ?? ''}
                onChange={(v) => set('disclaimer', v)}
                placeholder="Shown where appropriate, e.g. Results vary."
              />
            </Field>
          </section>

          {/* MEDIA */}
          <EditorSection title="Media">
            <ListInput
              label="Image paths / URLs"
              items={draft.images ?? []}
              onChange={(v) => set('images', v)}
              placeholder="Paste an image path or URL"
            />
            <ListInput
              label="Video paths / URLs"
              items={draft.videos ?? []}
              onChange={(v) => set('videos', v)}
              placeholder="Paste a video path or URL"
            />
          </EditorSection>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-border px-8 py-5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md bg-surface-elevated px-4 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className="rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-bg transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save product'}
          </button>
        </div>
      </div>
    </div>
  )
}

/* --------------------------- Small pieces ---------------------------- */

function EditorSection({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): JSX.Element {
  return (
    <section className="mb-6 rounded-lg border border-border bg-surface-elevated p-5">
      <h3 className="mb-4 text-sm font-semibold uppercase tracking-[0.04em] text-text-muted">
        {title}
      </h3>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  )
}

function Field({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): JSX.Element {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
        {label}
      </label>
      {children}
    </div>
  )
}

function TextInput({
  value,
  onChange,
  placeholder
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}): JSX.Element {
  return (
    <input
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-md border border-border bg-surface px-3 py-2.5 text-sm text-text-primary placeholder:text-text-faint focus:border-accent focus:outline-none"
    />
  )
}

function TextArea({
  value,
  onChange,
  placeholder
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}): JSX.Element {
  return (
    <textarea
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      rows={2}
      className="w-full resize-y rounded-md border border-border bg-surface px-3 py-2.5 text-sm text-text-primary placeholder:text-text-faint focus:border-accent focus:outline-none"
    />
  )
}

/** Add/remove list of short strings (selling points, claims, media). */
function ListInput({
  label,
  items,
  onChange,
  placeholder,
  accent
}: {
  label: string
  items: string[]
  onChange: (items: string[]) => void
  placeholder?: string
  accent?: 'ready' | 'danger'
}): JSX.Element {
  const [text, setText] = useState('')

  function add(): void {
    const v = text.trim()
    if (!v) return
    onChange([...items, v])
    setText('')
  }

  function remove(index: number): void {
    onChange(items.filter((_, i) => i !== index))
  }

  const chipClass =
    accent === 'ready'
      ? 'bg-status-ready/15 text-status-ready'
      : accent === 'danger'
        ? 'bg-danger/15 text-danger'
        : 'bg-surface text-text-secondary'

  return (
    <div className="flex flex-col gap-2">
      <label className="text-xs font-medium uppercase tracking-[0.04em] text-text-muted">
        {label}
      </label>
      {items.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {items.map((item, i) => (
            <li
              key={`${item}-${i}`}
              className={`flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm ${chipClass}`}
            >
              <span className="break-words">{item}</span>
              <button
                type="button"
                onClick={() => remove(i)}
                aria-label={`Remove ${item}`}
                className="shrink-0 text-text-muted transition-colors hover:text-danger"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          value={text}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          className="flex-1 rounded-md border border-border bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-faint focus:border-accent focus:outline-none"
        />
        <button
          type="button"
          onClick={add}
          className="rounded-md bg-surface px-4 py-2 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
        >
          Add
        </button>
      </div>
    </div>
  )
}

/* --------------------------- Delete confirm -------------------------- */

function ConfirmDelete({
  product,
  onCancel,
  onConfirm
}: {
  product: ProductSummary
  onCancel: () => void
  onConfirm: () => void
}): JSX.Element {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 px-6">
      <div className="w-full max-w-md rounded-lg border border-border bg-surface-hover p-6 shadow-[0_0_40px_rgba(0,0,0,0.5)]">
        <h3 className="text-lg font-medium">Delete this product?</h3>
        <p className="mt-2 text-sm text-text-secondary">
          “{product.name}” will be permanently removed. This can’t be undone.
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

export default ProductLibrary
