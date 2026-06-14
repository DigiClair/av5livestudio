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
| `av5:keys:clear`    | `keys.clear(name)`    | `SecretName`          | `SecretStatusMap` |
| `av5:obs:test`      | `obs.test(params)`    | `ObsTestParams`       | `ObsTestResult`   |

Shapes live in `/types/index.ts`. The OBS password is a **secret**
(`SecretName = 'obsPassword'`) and is stored in the Keychain, never in
`settings.json`.
