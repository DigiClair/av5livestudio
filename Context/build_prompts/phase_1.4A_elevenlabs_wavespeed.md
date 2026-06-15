Context: Phase 1.4 just shipped MiMo TTS as the active voice provider, but
MiMo's token-plan endpoint is rejecting Aliff's key (account/cluster issue on
their side — not our bug). Aliff wants MiMo TTS REMOVED entirely from the voice
generation flow. The two ACTIVE voice providers going forward are:
  1. **ElevenLabs** — Aliff has credits + a cloned voice. Must fetch and display
     his available voices from the API (especially Malay-capable ones).
  2. **WaveSpeed** — already has a key from Phase 1.1A. Use their TTS endpoint.

MiMo stays ONLY as the Script LLM (Settings → Script AI) — that works fine.
Remove all MiMo references from the VOICE/TTS system (keychain slot for mimo,
voice settings, voice wrapper, test button, voice picker, protocol references
to mimo as a voice provider). Keep the `mimo` keychain slot ONLY if it's shared
with the Script LLM — if it's separate from `openagentic`, keep it; if it was
voice-only, remove it.

Latest state: Phase 1.4 committed files are still unstaged (working tree dirty,
not yet committed). `npm run build` passes. Working tree has the Phase 1.4 voice
files. Modify them in place.

WORKING DIRECTORY:
  /Users/videoavenys/VDOAV5/Vibecode/AV5LiveStudio/

READ FIRST (source of truth):
  AGENTS.md
  Context/01_APP_ARCHITECTURE.md
  Context/04_FRAMEWORK_SYSTEM.md
  Context/06_CLEAN_ROOM_RULES.md
  Context/09_DESIGN_SYSTEM.md
  src/main/voice/mimo.ts           (being removed/gutted)
  src/main/voice/service.ts        (needs provider switch)
  src/main/voice/protocol.ts       (keep — av5audio:// is provider-agnostic)
  src/main/storage/audio.ts        (keep — storage is provider-agnostic)
  src/renderer/screens/Settings.tsx (voice section needs rework)
  src/renderer/screens/ScriptEditor.tsx (voice UI stays, provider label changes)
  types/index.ts                   (voice types need update)

REMINDERS (AGENTS.md hard rules):
  - Security: keys in Keychain only, never in renderer/code/git.
  - Clean room: forbidden words enforced.
  - If the guard blocks a commit, STOP and report.
  - Say "I decided X because Y"; don't claim Aliff approved anything.
  - One phase only. No avatar/OBS work.
  - Build must pass: `npm run build` clean.

============================================================
PART A — REMOVE MiMo FROM VOICE SYSTEM
============================================================

A1. Delete `src/main/voice/mimo.ts` entirely. It was the MiMo TTS wrapper —
    no longer needed for voice.

A2. Remove `mimo` from the voice provider type. The new type:
      export type VoiceProvider = 'elevenlabs' | 'wavespeed'
    Default provider in settings: `'elevenlabs'`

A3. Remove the `mimo` keychain slot ONLY if it was added purely for voice in
    Phase 1.4. Check: if `openagentic` is the key used for the Script LLM and
    `mimo` was added separately for TTS, then remove `mimo` from the allow-list
    in keychain/index.ts and ipc/index.ts. If `mimo` is also used by the Script
    LLM (check src/main/ai/llm.ts — does it read 'openagentic' or 'mimo'?),
    then KEEP it in the allow-list but remove it from the Voice & Audio UI group.
    REPORT which case you found.

A4. Remove all MiMo voice settings from types + storage defaults:
    - Remove `voice.mimo.baseUrl`, `voice.mimo.model`, `voice.mimo.voice`,
      `voice.mimo.format` from AppSettings / VoiceSettings / SettingsPatch.
    - Remove `MimoModel`, `MimoVoiceDescriptor`, `VoiceLanguageFamily`
      (if only used by MiMo voice), `BUILTIN_MIMO_VOICES`.
    - Remove the MiMo voice section from SETTINGS_DEFAULTS in storage/index.ts.
    - Remove the MiMo validation helpers (isMimoModel, isMimoVoiceId, etc.)
      from storage/index.ts.

A5. Remove the MiMo "Test connection" IPC handler (`av5:voice:test` if it was
    MiMo-specific). Replace it with provider-aware test handlers (see Part B/C).

A6. Remove the MiMo voice picker, MiMo base URL field, and MiMo model picker
    from the Settings → Voice & Audio UI. Replace with ElevenLabs + WaveSpeed
    sections (see Part D).

A7. Update the language/voice mismatch warning in ScriptEditor.tsx:
    - Remove the MiMo voice family logic (BUILTIN_MIMO_VOICES language tagging).
    - For ElevenLabs: the voice list from the API includes language metadata —
      use that to detect mismatch (see B4).
    - For WaveSpeed: if no language metadata is available, show a soft note
      "Preview before using live — voice language match not verified."

============================================================
PART B — ELEVENLABS TTS WRAPPER (active provider)
============================================================

B1. New file: `src/main/voice/elevenlabs.ts`. This is the ONLY place that calls
    ElevenLabs. Reads the `elevenlabs` key from the Keychain.

B2. ElevenLabs TTS API shape:
    - Endpoint: POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}
    - Auth: `xi-api-key: <key>` header
    - Headers: Content-Type: application/json, Accept: audio/mpeg
    - Body:
        {
          "text": "<section text>",
          "model_id": "eleven_multilingual_v2",
          "voice_settings": {
            "stability": 0.5,
            "similarity_boost": 0.75,
            "style": 0.0,
            "use_speaker_boost": true
          }
        }
    - Response: raw audio bytes (MP3 by default when Accept: audio/mpeg).
      NOT JSON — the response body IS the audio file.
    - Model choice: use `eleven_multilingual_v2` as default (supports Malay).
      Make it configurable in settings if easy, otherwise hardcode with a
      comment noting it can be made configurable later.

B3. `elevenlabsListVoices()` — fetch Aliff's available voices:
    - Endpoint: GET https://api.elevenlabs.io/v1/voices
    - Auth: `xi-api-key: <key>` header
    - Response: JSON with `{ voices: [{ voice_id, name, labels: { language, ... }, ... }] }`
    - Filter/sort to show Malay-capable voices prominently (look for
      `labels.language` containing "ms", "malay", "id" (Indonesian — close),
      or voices with `fine_tuning.language` = "ms"). Also show all other voices.
    - Return a simplified list: `{ voiceId: string, name: string, language?: string }[]`
    - Cache the list in memory for the session (don't re-fetch every time the
      Settings screen opens — fetch on demand when user clicks "Refresh voices"
      or on first open if cache is empty).

B4. `elevenlabsTest()` — connection probe:
    - Call GET https://api.elevenlabs.io/v1/user (returns subscription info).
    - Auth: `xi-api-key: <key>` header.
    - 200 = connected (optionally show character quota remaining).
    - 401 = invalid key. Other errors = network/server issue.
    - Timeout: 15s.

B5. `elevenlabsSynthesize({ text, voiceId, modelId? })`:
    - Returns: `{ audio: Buffer, mime: 'audio/mpeg' }`
    - Timeout: 60s.
    - Errors mapped to friendly strings.

============================================================
PART C — WAVESPEED TTS WRAPPER (active provider)
============================================================

C1. New file: `src/main/voice/wavespeed.ts`. Reads the `wavespeed` key from
    Keychain. WaveSpeed is ASYNC (submit → poll).

C2. WaveSpeed TTS API shape (from Phase 1.1A research):
    - Base: https://api.wavespeed.ai/api/v3
    - Submit: POST /predictions
      Auth: `Authorization: Bearer <key>`
      Body: (research the exact WaveSpeed TTS task shape — they support
      multiple TTS models. Use a sensible default like their ElevenLabs-
      compatible or Coqui model. If you can't determine the exact shape from
      the codebase or docs, implement a STUB that returns a clear error
      "WaveSpeed TTS model not yet configured — use ElevenLabs for now" and
      mark it with a TODO. Don't guess and break things.)
    - Poll: GET /predictions/{id}/result until status = completed | failed.
      Poll interval: 1s, max 60s.
    - Response on completion: audio URL or base64 (depends on model).

C3. `wavespeedTest()` — reuse the existing test from `src/main/wavespeed/controller.ts`
    (Phase 1.1A already built this). Just wire it into the new voice test IPC
    if not already connected.

C4. `wavespeedSynthesize({ text, voiceId?, model? })`:
    - If you can determine the correct WaveSpeed TTS task shape, implement it.
    - If not, implement a stub that throws a friendly error:
      "WaveSpeed TTS is configured but the generation model hasn't been set up
      yet. Use ElevenLabs for now."
    - This is acceptable — Aliff's primary is ElevenLabs. WaveSpeed TTS can be
      fully wired in a later sub-phase once we confirm their exact model/params.

============================================================
PART D — SETTINGS UI: VOICE & AUDIO (reworked)
============================================================

D1. Voice & Audio section in Settings now shows:
    - **Active voice provider** dropdown: ElevenLabs (default) | WaveSpeed
    - **ElevenLabs** group:
        * API key row (already exists — `elevenlabs` in Keychain)
        * "Test connection" button → calls elevenlabsTest()
        * Voice picker: a dropdown/list populated by "Fetch voices" button
          that calls elevenlabsListVoices(). Show voice name + language tag.
          Malay/Indonesian voices should be visually highlighted or sorted to
          top. Selected voice ID saved to settings as `voice.elevenlabs.voiceId`.
        * Model picker (optional): default `eleven_multilingual_v2`, maybe a
          dropdown with `eleven_multilingual_v2` and `eleven_turbo_v2_5` if
          easy. Otherwise just show the model name as info text.
    - **WaveSpeed** group:
        * API key row (already exists — `wavespeed` in Keychain)
        * "Test connection" button (reuse existing wavespeed test)
        * Note: "WaveSpeed TTS generation coming soon — use ElevenLabs for now"
          (if you stubbed C4). Or a voice/model picker if you implemented it.
    - Remove ALL MiMo fields (base URL, model picker, voice picker, test button)
      from this section.

D2. Voice settings shape in settings.json (non-secret):
      voice: {
        provider: 'elevenlabs' | 'wavespeed',    // default 'elevenlabs'
        elevenlabs: {
          voiceId: string,       // selected voice ID (from the fetched list)
          voiceName: string,     // display name (cached so we don't need to
                                 // re-fetch just to show the label)
          modelId: string        // default 'eleven_multilingual_v2'
        },
        wavespeed: {
          model: string,         // TTS model identifier (TBD)
          voiceId: string        // voice identifier (TBD)
        }
      }

D3. The "Generate Voice" buttons in ScriptEditor should show the active
    provider name under the buttons (e.g. "Chloe · ElevenLabs · MP3" or
    "WaveSpeed · generating...").

============================================================
PART E — SERVICE LAYER: PROVIDER SWITCH
============================================================

E1. Update `src/main/voice/service.ts`:
    - Read `voice.provider` from settings.
    - If 'elevenlabs': call elevenlabsSynthesize with the configured voiceId.
    - If 'wavespeed': call wavespeedSynthesize.
    - Remove all mimoSynthesize references.

E2. Update the `SectionVoice` type:
    - `provider` field: 'elevenlabs' | 'wavespeed' (remove 'mimo')
    - Keep the rest (status, voice, model, format, path, durationMs, etc.)
    - Format for ElevenLabs is always 'mp3' (their default output).

E3. IPC channels update:
    - `av5:voice:test` → now provider-aware. Reads settings.voice.provider,
      calls the right test function. OR split into `av5:voice:test:elevenlabs`
      and `av5:voice:test:wavespeed` — pick whichever is cleaner.
    - `av5:voice:listVoices` → NEW. Calls elevenlabsListVoices() (only works
      when provider is elevenlabs and key is set). Returns the voice list.
    - Keep `av5:voice:generate`, `av5:voice:generateAll`, `av5:voice:audioPath`,
      `av5:voice:clear` — they're provider-agnostic (the service layer routes).

E4. Update preload bridge:
    - `window.av5.voice.test()` — still works (provider-aware internally)
    - `window.av5.voice.listVoices()` — NEW
    - Keep generate/generateAll/audioPath/clear as-is.

============================================================
PART F — LANGUAGE MISMATCH WARNING (updated for ElevenLabs)
============================================================

F1. ElevenLabs voices from the API include language metadata. When the fetched
    voice list is available, tag the selected voice with its language(s).
    - If script language is 'ms' (Bahasa Malaysia) and the selected voice's
      language doesn't include 'ms' or 'id' (Indonesian) or 'malay':
      WARN "This script is in Bahasa Malaysia but the selected voice may not
      support Malay natively. Preview before using on-stream."
    - If script language is 'en' and voice is clearly non-English: similar warn.
    - If language metadata is unavailable (WaveSpeed stub): soft note
      "Preview before using live."
    - Warning still DOES NOT block generation.

============================================================
PART G — CLEANUP + HYGIENE
============================================================

G1. Delete `src/main/voice/mimo.ts`.
G2. Remove any dead imports referencing mimo voice types/functions.
G3. `npm run build` must pass clean (zero errors, zero warnings).
G4. Pre-commit guard must pass.
G5. No secrets in any file. No settings.json staged.
G6. STOP BEFORE COMMITTING — VDOAV5 will verify, then Aliff approves.

============================================================
ACCEPTANCE — Phase 1.4A is done when:
============================================================
  1. MiMo is completely gone from the voice/TTS system (no mimo.ts, no MiMo
     voice types, no MiMo voice settings, no MiMo test button in Voice & Audio).
     The `mimo` keychain slot may remain if used by Script LLM.
  2. ElevenLabs is a fully active provider: key → test → fetch voices (with
     Malay voices visible) → select voice → generate per-section audio → play.
  3. WaveSpeed is either fully active OR cleanly stubbed with a friendly message
     telling Aliff to use ElevenLabs for now.
  4. Settings → Voice & Audio shows provider dropdown (ElevenLabs default),
     ElevenLabs voice list (fetched from API), and WaveSpeed section.
  5. Language mismatch warning works with ElevenLabs voice metadata.
  6. Script Editor voice UI still works (generate, play, regenerate, clear,
     generate-all, status chips, provider label).
  7. `npm run build` clean. Pre-commit guard passes. No secrets in code.

REPORT BACK with:
  - Whether you kept or removed the `mimo` keychain slot (and why).
  - The ElevenLabs request shapes you implemented (TTS + list voices + test).
  - Whether WaveSpeed TTS is fully implemented or stubbed (and why).
  - The renderer playback strategy — confirm av5audio:// protocol still works.
  - List of new/changed/deleted files.
  - Output of `npm run build` (last ~20 lines).
  - Output of `git status`.
  - Anything you decided unilaterally.
