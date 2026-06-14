import { ipcMain } from 'electron'
import type {
  AppSettingsPatch,
  ObsTestParams,
  ProductInput,
  SecretName
} from '../../../types'
import { getAllStatuses, setSecret, deleteSecret } from '../keychain'
import { getSettings, updateSettings } from '../storage'
import { testConnection } from '../obs/controller'
import { testConnection as testWaveSpeed } from '../wavespeed/controller'
import {
  listProducts,
  getProduct,
  saveProduct,
  deleteProduct
} from '../storage/products'

/**
 * IPC registration (Context/04 §3 + §4).
 *
 * Each channel below has a matching method on window.av5 (see src/preload).
 * Rules enforced here:
 *   - All renderer input is treated as untrusted and validated/coerced.
 *   - Secret VALUES never travel back to the renderer — key channels return
 *     only the status map (set/unset).
 *   - Errors are turned into friendly Error messages; raw internals stay in
 *     the main-process log.
 *
 * Channel list:
 *   av5:settings:get    -> AppSettings
 *   av5:settings:set    (patch) -> AppSettings
 *   av5:keys:status     -> SecretStatusMap
 *   av5:keys:set        (name, value) -> SecretStatusMap
 *   av5:keys:clear      (name) -> SecretStatusMap
 *   av5:obs:test        (params) -> ObsTestResult
 *   av5:wavespeed:test  -> WaveSpeedTestResult
 *   av5:products:list   -> ProductSummary[]
 *   av5:products:get    (id) -> Product | null
 *   av5:products:save   (input) -> Product
 *   av5:products:delete (id) -> void
 */

const VALID_SECRETS: readonly SecretName[] = [
  'openagentic',
  'elevenlabs',
  'heygen',
  'wavespeed',
  'obsPassword'
]

function assertSecretName(name: unknown): asserts name is SecretName {
  if (typeof name !== 'string' || !VALID_SECRETS.includes(name as SecretName)) {
    throw new Error('Unknown secret name')
  }
}

export function registerIpcHandlers(): void {
  // --- Settings ---------------------------------------------------------
  ipcMain.handle('av5:settings:get', async () => {
    return getSettings()
  })

  ipcMain.handle('av5:settings:set', async (_event, patch: AppSettingsPatch) => {
    return updateSettings(patch ?? {})
  })

  // --- Secret keys (status in/out only; values never returned) ----------
  ipcMain.handle('av5:keys:status', async () => {
    return getAllStatuses()
  })

  ipcMain.handle('av5:keys:set', async (_event, name: unknown, value: unknown) => {
    assertSecretName(name)
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new Error('Please enter a value before saving.')
    }
    await setSecret(name, value.trim())
    return getAllStatuses()
  })

  ipcMain.handle('av5:keys:clear', async (_event, name: unknown) => {
    assertSecretName(name)
    await deleteSecret(name)
    return getAllStatuses()
  })

  // --- OBS ---------------------------------------------------------------
  ipcMain.handle('av5:obs:test', async (_event, params: ObsTestParams) => {
    return testConnection(params)
  })

  // --- WaveSpeed (read-only key check; never submits a generation) -------
  ipcMain.handle('av5:wavespeed:test', async () => {
    return testWaveSpeed()
  })

  // --- Products (skincare library; plain JSON, no secrets) ---------------
  ipcMain.handle('av5:products:list', async () => {
    return listProducts()
  })

  ipcMain.handle('av5:products:get', async (_event, id: unknown) => {
    if (typeof id !== 'string') throw new Error('Invalid product id.')
    return getProduct(id)
  })

  ipcMain.handle('av5:products:save', async (_event, input: ProductInput) => {
    return saveProduct(input ?? {})
  })

  ipcMain.handle('av5:products:delete', async (_event, id: unknown) => {
    if (typeof id !== 'string') throw new Error('Invalid product id.')
    await deleteProduct(id)
  })
}
