import { app } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import { randomUUID } from 'crypto'
import type {
  Product,
  ProductCategory,
  ProductInput,
  ProductSummary,
  StockStatus
} from '../../../types'

/**
 * Product storage (Context/01 §5, Context/04 §5).
 *
 * One JSON file per product at:
 *   ~/Library/Application Support/AV5LiveStudio/products/<id>.json
 *
 * Writes are atomic (temp file -> rename). Before overwriting an existing
 * product file we copy it to <id>.json.backup, so a bad save can be recovered.
 * This is plain product knowledge — no secrets ever live here.
 */

const SCHEMA_VERSION = 1
const VALID_CATEGORIES: readonly ProductCategory[] = ['skincare']
const VALID_STOCK: readonly StockStatus[] = [
  'in_stock',
  'low_stock',
  'out_of_stock',
  'preorder'
]

function productsDir(): string {
  return join(app.getPath('userData'), 'products')
}

function productFile(id: string): string {
  return join(productsDir(), `${id}.json`)
}

function nowIso(): string {
  return new Date().toISOString()
}

async function ensureDir(): Promise<void> {
  await fs.mkdir(productsDir(), { recursive: true })
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await fs.access(path)
    return true
  } catch {
    return false
  }
}

/* ----------------------------- validation ----------------------------- */

/** Coerce an unknown value into a clean array of non-empty trimmed strings. */
function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim())
    .filter((v) => v.length > 0)
}

function toOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

function toCategory(value: unknown): ProductCategory {
  return VALID_CATEGORIES.includes(value as ProductCategory)
    ? (value as ProductCategory)
    : 'skincare'
}

function toStockStatus(value: unknown): StockStatus | undefined {
  return VALID_STOCK.includes(value as StockStatus)
    ? (value as StockStatus)
    : undefined
}

/**
 * Normalize arbitrary parsed/incoming data into a complete Product. Used both
 * when reading from disk (raw JSON) and when saving (renderer input). The
 * provided id/createdAt win so reads are stable; save() supplies them.
 */
function normalize(raw: unknown, id: string, createdAt: string): Product {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    id,
    brand: typeof o.brand === 'string' ? o.brand.trim() : '',
    name: typeof o.name === 'string' ? o.name.trim() : '',
    category: toCategory(o.category),
    shortName: toOptionalString(o.shortName),
    price: toOptionalString(o.price),
    promoPrice: toOptionalString(o.promoPrice),
    stockStatus: toStockStatus(o.stockStatus),

    sellingPoints: toStringList(o.sellingPoints),
    proofPoints: toStringList(o.proofPoints),

    skinType: toOptionalString(o.skinType),
    ingredientHighlights: toStringList(o.ingredientHighlights),
    texture: toOptionalString(o.texture),
    howToUse: toOptionalString(o.howToUse),
    whoShouldUse: toOptionalString(o.whoShouldUse),
    whoShouldAvoid: toOptionalString(o.whoShouldAvoid),
    routineStep: toOptionalString(o.routineStep),

    claimAllowed: toStringList(o.claimAllowed),
    claimBlocked: toStringList(o.claimBlocked),
    disclaimer: toOptionalString(o.disclaimer),

    images: toStringList(o.images),
    videos: toStringList(o.videos),

    schemaVersion: SCHEMA_VERSION,
    createdAt,
    updatedAt: nowIso()
  }
}

/* ------------------------------ atomic IO ------------------------------ */

async function writeAtomic(product: Product): Promise<void> {
  await ensureDir()
  const target = productFile(product.id)
  // Keep a recoverable copy of the previous version before overwriting.
  if (await fileExists(target)) {
    await fs.copyFile(target, `${target}.backup`).catch(() => {
      /* backup is best-effort; never block a save on it */
    })
  }
  const tmp = `${target}.tmp`
  await fs.writeFile(tmp, JSON.stringify(product, null, 2), 'utf8')
  await fs.rename(tmp, target)
}

/* ------------------------------ public API ----------------------------- */

export async function listProducts(): Promise<ProductSummary[]> {
  try {
    const entries = await fs.readdir(productsDir())
    const ids = entries
      .filter((f) => f.endsWith('.json') && !f.endsWith('.backup'))
      .map((f) => f.slice(0, -'.json'.length))

    const products = await Promise.all(ids.map((id) => getProduct(id)))
    return products
      .filter((p): p is Product => p !== null)
      .map((p) => ({
        id: p.id,
        brand: p.brand,
        name: p.name,
        category: p.category,
        price: p.price,
        promoPrice: p.promoPrice,
        stockStatus: p.stockStatus,
        hasClaimGuidance: p.claimAllowed.length > 0 || p.claimBlocked.length > 0,
        updatedAt: p.updatedAt
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return []
    throw error
  }
}

export async function getProduct(id: string): Promise<Product | null> {
  if (typeof id !== 'string' || id.trim().length === 0) return null
  try {
    const text = await fs.readFile(productFile(id), 'utf8')
    const parsed = JSON.parse(text) as Record<string, unknown>
    const createdAt =
      typeof parsed.createdAt === 'string' ? parsed.createdAt : nowIso()
    const product = normalize(parsed, id, createdAt)
    // Preserve the stored updatedAt on read (normalize stamps a fresh one).
    product.updatedAt =
      typeof parsed.updatedAt === 'string' ? parsed.updatedAt : product.updatedAt
    return product
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return null
    // Corrupt JSON: surface as not-found rather than crashing the list.
    return null
  }
}

/** Create (no id) or update (existing id). Returns the saved product. */
export async function saveProduct(input: ProductInput): Promise<Product> {
  if (!input || typeof input !== 'object') {
    throw new Error('Invalid product data.')
  }
  if (typeof input.name !== 'string' || input.name.trim().length === 0) {
    throw new Error('A product name is required.')
  }

  const isUpdate =
    typeof input.id === 'string' && input.id.trim().length > 0
  const id = isUpdate ? (input.id as string) : randomUUID()

  // Preserve original createdAt on update.
  let createdAt = nowIso()
  if (isUpdate) {
    const existing = await getProduct(id)
    if (existing) createdAt = existing.createdAt
  }

  const product = normalize(input, id, createdAt)
  await writeAtomic(product)
  return product
}

export async function deleteProduct(id: string): Promise<void> {
  if (typeof id !== 'string' || id.trim().length === 0) {
    throw new Error('Invalid product id.')
  }
  try {
    await fs.unlink(productFile(id))
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error
  }
  // Best-effort: also remove the backup so a delete is complete.
  await fs.unlink(`${productFile(id)}.backup`).catch(() => {
    /* no backup to remove */
  })
}
