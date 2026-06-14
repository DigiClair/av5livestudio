# IPC channels

Every channel here is a named `ipcMain.handle` with a matching
`ipcRenderer.invoke` wrapper in `src/preload/index.ts`, surfaced to the UI as a
typed method on `window.av5`. The renderer never talks to the filesystem, the
Keychain, or the network directly — it only invokes these channels.

Rules:
- All renderer input is untrusted: validate/coerce in the handler.
- Secret **values** never cross back to the renderer. Key channels return only a
  status map (`set` / `unset`). Values are never logged or written to JSON.
- Handlers throw friendly `Error` messages; raw internals stay in the main log.

| Channel             | window.av5            | Input                 | Returns           |
| ------------------- | --------------------- | --------------------- | ----------------- |
| `av5:settings:get`  | `settings.get()`      | —                     | `AppSettings`     |
| `av5:settings:set`  | `settings.set(patch)` | `AppSettingsPatch`    | `AppSettings`     |
| `av5:keys:status`   | `keys.status()`       | —                     | `SecretStatusMap` |
| `av5:keys:set`      | `keys.set(name,val)`  | `SecretName`, `string`| `SecretStatusMap` |
| `av5:keys:clear`    | `keys.clear(name)`    | `SecretName`          | `SecretStatusMap`   |
| `av5:obs:test`      | `obs.test(params)`    | `ObsTestParams`       | `ObsTestResult`     |
| `av5:wavespeed:test`| `wavespeed.test()`    | —                     | `WaveSpeedTestResult`|
| `av5:products:list` | `products.list()`     | —                     | `ProductSummary[]`  |
| `av5:products:get`  | `products.get(id)`    | `string`              | `Product \| null`   |
| `av5:products:save` | `products.save(input)`| `ProductInput`        | `Product`           |
| `av5:products:delete`| `products.delete(id)`| `string`              | `void`              |
| `av5:scripts:list`  | `scripts.list()`      | —                     | `ScriptSummary[]`   |
| `av5:scripts:get`   | `scripts.get(id)`     | `string`              | `Script \| null`    |
| `av5:scripts:save`  | `scripts.save(input)` | `ScriptInput`         | `Script`            |
| `av5:scripts:delete`| `scripts.delete(id)`  | `string`              | `void`              |
| `av5:scripts:generate`| `scripts.generate(p)`| `ScriptGenerateParams`| `Script`           |
| `av5:llm:test`      | `llm.test()`          | —                     | `LlmTestResult`     |

Shapes live in `/types/index.ts`. The OBS password is a **secret**
(`SecretName = 'obsPassword'`) and is stored in the Keychain, never in
`settings.json`.

`av5:wavespeed:test` is **read-only**: it probes the WaveSpeed result endpoint
with the stored key to check auth (401 reject / 403 not-activated / 429
rate-limited / otherwise verified). It never submits a generation task, so it
spends no credits. Voice/avatar generation via WaveSpeed is deferred to Phase
1.4 / 1.5.

`av5:products:*` stores one JSON file per product under
`userData/products/<id>.json` (atomic temp→rename, plus a `.backup` before
overwrite). This is plain product knowledge — no secrets. The `name` field is
required on save; the server generates the `id` on create and stamps
`schemaVersion` / `createdAt` / `updatedAt`.

`av5:scripts:*` stores one JSON file per script under
`userData/scripts/<id>.json` (same atomic + `.backup` pattern). `scripts.generate`
loads the product, builds the claim-safe prompt (`ai/prompts/scriptPrompt.ts`),
calls OpenAgentic via `ai/llm.ts`, and saves a `'generated'` script.

`av5:llm:*` — the OpenAgentic key is read **only in main** from the Keychain,
never returned to the renderer or logged. The non-secret LLM `baseUrl` and
`model` live in `settings.json` and are editable in Settings. `llm.test` makes a
tiny 1-token chat-completions call to confirm key + endpoint + model work.
