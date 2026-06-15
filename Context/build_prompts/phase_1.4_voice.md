# OpenCode Build Prompt — Phase 1.4: Voice (MiMo TTS active; ElevenLabs/WaveSpeed key slots only)

Recorded per the agent workflow. Result goes back to VDOAV5 for light QA.
This phase wires the FIRST audio output of the app: each script section becomes
spoken audio, previewable in the editor.

============================================================
COPY EVERYTHING BETWEEN >>> START and >>> END INTO OPENCODE
============================================================

>>> START

Context: Phases 1.0, 1.1, 1.1A, 1.2, 1.3 are DONE, committed, approved. The app
launches to Home (dark + champagne-gold, pipeline stepper); Settings stores four
API keys (OpenAgentic-compatible LLM, ElevenLabs, HeyGen, WaveSpeed) + OBS
password in the macOS Keychain behind the typed window.av5 bridge; the Product
Library has 3 real Avenys skincare products; the Script Editor generates and
saves claim-safe scripts (EN + Bahasa Malaysia) using an OpenAI-compatible LLM
endpoint. Aliff is currently using **Xiaomi MiMo v2.5** as that LLM (the
openagentic.id endpoint is unreachable from his network). Latest commit: 360d94a.
Working tree clean.

This is Phase 1.4: VOICE. Convert each script section into spoken audio,
previewable per section in the Script Editor. The ACTIVE voice provider for v1
is **Xiaomi MiMo TTS** (Aliff has free MiMo TTS credits — 100 RPM / 10M tokens
across `mimo-v2.5-tts`, `mimo-v2.5-tts-voiceclone`, `mimo-v2.5-tts-voicedesign`).
ElevenLabs and WaveSpeed get KEY-INPUT-ONLY slots in this phase — Aliff will
plug them in later; do NOT build their generation pipelines now.

WORKING DIRECTORY:
  /Users/videoavenys/VDOAV5/Vibecode/AV5LiveStudio/

READ FIRST (source of truth):
  AGENTS.md
  Context/01_APP_ARCHITECTURE.md     (§4 AI service layer; voice wrapper)
  Context/02_UI_CONTEXT.md           (Script Editor; per-section preview)
  Context/03_PROGRESS_TRACKER.md     (Phase 1.4 acceptance)
  Context/04_FRAMEWORK_SYSTEM.md     (AI wrapper §6, storage §5, IPC, done-rules)
  Context/05_PRODUCT_WORKFLOW.md     (script -> voice handoff)
  Context/06_CLEAN_ROOM_RULES.md
  Context/09_DESIGN_SYSTEM.md

REMINDERS (AGENTS.md hard rules):
  - Security: contextIsolation true / nodeIntegration false / sandbox true.
    Renderer never touches fs / Keychain / network directly — all via window.av5
    to main. Voice provider keys are read ONLY in main (from Keychain), never
    sent to the renderer, never logged. Renderer only set/clear/status.
  - Clean room: forbidden words enforced. Our own naming.
  - If the guard blocks a commit, STOP and report — never delete to pass.
  - Say "I decided X because Y"; don't claim Aliff approved anything.
  - One phase only. Stop after Phase 1.4 is verified. No avatar/OBS work yet.
  - Build must pass: `npm run build` clean (typecheck + bundle all 3 layers).

GOAL OF THIS PHASE:
  Aliff opens a generated script, clicks "Generate Voice" on a section, hears
  the audio, can re-listen, can regenerate, and the audio is saved with the
  script so it persists across app restarts. He can also generate ALL sections
  at once. The script status advances to "Voice Ready" when every section has
  audio. A clear warning shows when the chosen voice doesn't match the script
  language (Malay text + non-Malay voice).

============================================================
PART A — KEYCHAIN SLOTS (lightweight; no generation for ElevenLabs/WaveSpeed)
============================================================

A1. Add `mimo` to the secret allow-list in `src/main/keychain/index.ts` and the
    IPC allow-list in `src/main/ipc/index.ts` (mirror how `elevenlabs` and
    `wavespeed` are listed). Update the `SecretStatusMap` type so the renderer
    can show a status row for it.

A2. Settings -> "Voice & Audio" group (NEW section in the Settings screen):
      - Active voice provider: dropdown (default: **MiMo**), options:
        MiMo (active), ElevenLabs (key only — generation coming later),
        WaveSpeed (key only — generation coming later).
      - Three key rows, each with the SAME pattern as existing key rows
        (masked input, Save, Clear, status pill):
          * MiMo API Key                — saves to Keychain as `mimo`
          * ElevenLabs API Key          — saves to Keychain as `elevenlabs`
          * WaveSpeed API Key (existing — DO NOT duplicate; show the row in
            this group too if cleaner, OR leave it where it is and add a small
            note "WaveSpeed key managed in API Keys section above". Pick the
            cleanest UX and report your choice.)
      - MiMo "Test connection" button (read-only, no credits spent — see B3).
      - ElevenLabs + WaveSpeed: NO test button in this phase (or a disabled
        button labelled "Test (coming in voice/avatar phase)"). Don't spend
        credits. Don't build the generation wrappers.
      - Voice settings (non-secret -> settings.json):
          * `voice.provider`: 'mimo' | 'elevenlabs' | 'wavespeed' (default 'mimo')
          * `voice.mimo.baseUrl`: string (default 'https://api.xiaomimimo.com/v1')
          * `voice.mimo.model`: 'mimo-v2.5-tts' (default)
                                 | 'mimo-v2.5-tts-voiceclone'
                                 | 'mimo-v2.5-tts-voicedesign'
                                 (For Phase 1.4 we ONLY use `mimo-v2.5-tts`.
                                 The other two are listed for future phases —
                                 if you expose them in the UI, mark them
                                 "(advanced — coming later)" and disable them.)
          * `voice.mimo.voice`: string (default `mimo_default`)
          * `voice.mimo.format`: 'mp3' | 'wav' (default 'wav')

============================================================
PART B — MiMo TTS WRAPPER (the active provider; main process only)
============================================================

B1. New file: `src/main/voice/mimo.ts`. This is the ONLY place that calls MiMo.
    Reads the `mimo` key from the Keychain. Reads `voice.mimo.*` from settings.

B2. MiMo TTS API — verified shape (don't re-research; build to this):
    - Endpoint:   POST {voice.mimo.baseUrl}/chat/completions
                  (note: same endpoint as chat — TTS is multiplexed onto
                   chat/completions on MiMo)
    - Auth:       `Authorization: Bearer <mimo_key>`  (also accepted: `api-key`
                  header — pick one, Bearer is fine)
    - Headers:    Content-Type: application/json
    - Body:
        {
          "model": "<voice.mimo.model>",       // e.g. "mimo-v2.5-tts"
          "messages": [
            // Optional user turn carries STYLE / NATURAL-LANGUAGE direction
            // (won't be spoken). Use this to inject our tone hint, e.g. for
            // skincare live selling: "Friendly, confident female host;
            // moderate pace; clear product enunciation."
            { "role": "user",      "content": "<style hint>" },
            // The text TO BE SPOKEN goes in the ASSISTANT role's content.
            { "role": "assistant", "content": "<the section text>" }
          ],
          "audio": {
            "format": "<voice.mimo.format>",   // "wav" or "mp3"
            "voice":  "<voice.mimo.voice>"     // built-in voice ID
          },
          "stream": false
        }
    - Response: standard chat-completion JSON. Audio is base64 in
        `choices[0].message.audio.data`. Decode with Buffer.from(b64, 'base64').
    - Built-in voice IDs (English + Chinese only — there is NO native Malay
      voice in MiMo's built-in list; that's why we need the language warning):
        mimo_default                 (default; cluster-dependent)
        Mia, Chloe                   (English, female)
        Milo, Dean                   (English, male)
        冰糖, 茉莉                    (Chinese, female)
        苏打, 白桦                    (Chinese, male)
      Hardcode this list in a small const `BUILTIN_MIMO_VOICES` so the Settings
      voice dropdown can render it (with `mimo_default` as the first / default
      pick).

B3. `mimoTest()` — read-only connection probe (Settings "Test" button):
    - Send a TINY chat call (NOT a TTS call) to {baseUrl}/chat/completions with
      `model: "mimo-v2.5-tts"`, a 1-token-ish dummy ask, but wrapped to NOT
      actually request audio (or request 1-character audio with `wav`). The
      goal: prove the key + base URL reach the API and auth succeeds, with
      minimal cost. If a healthy 200 returns, "Connected". If 401/403, show
      "Invalid key". Other 4xx/5xx → show provider message. Network/timeout →
      "Could not reach <baseUrl>".  PICK the cheapest probe you can justify
      and REPORT exactly what you implemented (request shape + response check).
    - Timeout: 15s. No retries on the probe.

B4. `mimoSynthesize({ text, voice, format, model, styleHint? })` — the real
    generation function, called per section (Part C):
    - Returns: `{ audio: Buffer, mime: 'audio/wav'|'audio/mpeg', durationMs?: number }`
      (durationMs optional; if not derivable, omit).
    - Errors mapped to readable strings (auth, rate-limit, server, timeout,
      malformed response).
    - Timeout: 60s for a single section.

============================================================
PART C — STORAGE: section audio files alongside the script
============================================================

C1. Audio storage layout under userData (lowercase `av5livestudio` — same as
    products/scripts):
        ~/Library/Application Support/av5livestudio/audio/<scriptId>/<sectionId>.<ext>
    where `<ext>` is `wav` or `mp3`. One file per script section. Write
    atomically (temp file + rename). Create dirs as needed (mode 0700 dir,
    0600 files — match the existing keychain blob pattern).

C2. Extend the script schema (in `src/types/index.ts` or wherever the script
    type lives) with a per-section voice manifest:
        section.voice = {
          status: 'none' | 'generating' | 'ready' | 'error',
          provider: 'mimo',           // (only mimo in v1)
          voice: string,               // e.g. 'Chloe'
          model: string,               // e.g. 'mimo-v2.5-tts'
          format: 'wav' | 'mp3',
          path: string | null,         // absolute path under userData/audio/...
          durationMs: number | null,
          generatedAt: string | null,  // ISO
          error?: string | null
        }
    Bump the script `schemaVersion` (e.g. 1 -> 2) and write a one-shot migration
    that fills `voice = { status: 'none', ... }` on read for older scripts.
    Don't mutate existing scripts on disk until they're saved again.

C3. Aggregate script status: when ALL sections have `voice.status === 'ready'`,
    bump the SCRIPT-level status to `'voice_ready'` (mirror the existing status
    chain Draft -> Generated -> Voice Ready). When any section has `'error'`
    or `'none'`, the script returns to `'generated'`.

C4. Cleanup: deleting a script (existing `av5:scripts:delete`) must also delete
    its `audio/<scriptId>/` directory. Deleting/regenerating one section's
    audio replaces just that one file.

============================================================
PART D — IPC + PRELOAD BRIDGE
============================================================

D1. New IPC channels (mirror existing patterns in `src/main/ipc/`):
    `av5:voice:test`       -> probes MiMo (B3). No args.  Returns
                              `{ ok: boolean, message: string }`.
    `av5:voice:generate`   -> args `{ scriptId, sectionId }`. Generates ONE
                              section's audio (B4 + C1 + C2). Returns
                              `{ ok: boolean, sectionVoice: SectionVoice, message?: string }`.
    `av5:voice:generateAll`-> args `{ scriptId }`. Iterates sections sequentially
                              (NOT parallel — keep MiMo polite), reports each
                              one's outcome. Returns `{ results: [{ sectionId, ok, message? }] }`.
                              Persist after each section (so a mid-run crash
                              keeps successful sections).
    `av5:voice:audioPath`  -> args `{ scriptId, sectionId }`. Returns the
                              absolute file path so the renderer can play it
                              (see D3 below).
    `av5:voice:clear`      -> args `{ scriptId, sectionId }`. Deletes the audio
                              file and resets `section.voice` to default.

D2. Add the `mimo` secret to the IPC allow-list and the preload bridge for
    set/clear/status (same shape as `elevenlabs`/`wavespeed`).

D3. Renderer playback strategy — pick ONE and report:
    Option (a) Convert to a `file://` URL via the preload bridge and feed it
               to an `<audio>` element. Simple, but file:// in sandboxed
               renderers can be fiddly.
    Option (b) Read the file in main on demand and stream a base64 data URL
               (or a Buffer) to the renderer. Heavier but works without file://
               privileges in the renderer.
    Option (c) Register a custom protocol (e.g. `av5audio://`) in main that
               serves files from the audio dir. Cleanest for streaming/seek.
    Recommend (c) if it's not a big lift; otherwise (b). The audio will be
    short (per-section). Whatever you choose, the renderer must NOT have direct
    fs access — the path must come from main and be served by main.

D4. Update `src/preload/index.ts` typed bridge with the new `voice` namespace:
    `window.av5.voice.test()`, `.generate(scriptId, sectionId)`,
    `.generateAll(scriptId)`, `.audioPath(scriptId, sectionId)`, `.clear(...)`.

============================================================
PART E — UI: SCRIPT EDITOR PER-SECTION PREVIEW + LANGUAGE WARNING
============================================================

E1. In the Script Editor, each section card gets a small voice control row:
      - Status chip: "No voice" / "Generating..." / "Ready" / "Error"
                     (gold = working, sage = ready, coral = error;
                     match Context/09_DESIGN_SYSTEM.md tokens)
      - Buttons:
          [ Generate Voice ]    (when status none/error)
          [ ▶ Play ] [ Regenerate ] [ Clear ]    (when status ready)
          [ ⌛ Generating... ]   (disabled while in flight)
      - The audio plays inline (HTML5 <audio>); only one section plays at a
        time (pause others when one starts).
      - Show the chosen voice name + model + format under the buttons in
        muted text (e.g. "Chloe · mimo-v2.5-tts · wav").

E2. Toolbar above the section list: a single
        [ Generate Voice for All Sections ]
    primary-gold button (one primary per screen — the existing Generate Script
    button must DOWNGRADE to secondary when a script is already generated, so
    we never have two gold primaries fighting for attention).

E3. LANGUAGE / VOICE MISMATCH WARNING (the "claim-safe-style" UX moment for
    voice). Logic:
      - Tag each built-in MiMo voice with its language family:
          english:  Mia, Chloe, Milo, Dean
          chinese:  冰糖, 茉莉, 苏打, 白桦
          unknown:  mimo_default      (cluster-dependent — treat as unknown)
      - Compare against the SCRIPT's language (`'en' | 'ms'`).
        * en + english voice  -> OK, no warning.
        * ms + (english | chinese) voice -> WARN: "This script is in Bahasa
          Malaysia but the selected voice (Chloe) is an English voice. The
          generated audio may sound unnatural. Use a Malay voice via voice
          cloning later, or test before using on-stream."
        * en + chinese voice  -> WARN equivalent.
        * unknown (mimo_default) -> SOFT note: "Default voice is auto-selected
          per cluster — preview before using live."
      - The warning appears (a) above the section list when applicable, with
        a "Change voice" link that opens Settings -> Voice & Audio, AND
        (b) in a tooltip on the section's "Generate Voice" button so it's
        impossible to miss right before generation.
      - The warning DOES NOT block generation. Aliff can override.

E4. Script Editor language default — small fix while we're here:
      Currently the editor hardcodes `useState('en')`, ignoring the Settings
      default-language choice. Change it to read the Settings default language
      on mount. Existing scripts keep their saved language (don't overwrite).
      This is a tiny fix and squarely related to voice (because mismatch
      hinges on the script's language being right). If it's more than a
      ~10-line change for some reason, leave it and just NOTE it.

============================================================
PART F — SECRETS / GIT HYGIENE (don't get burned again)
============================================================

F1. STOP BEFORE COMMITTING. Run `git diff --cached` and `git status` and
    confirm:
      - No `mimo` / `elevenlabs` / `wavespeed` key value is staged
        (scan for anything that LOOKS like a key — long alnum strings).
      - No `secure/` blob, no `*.bin`, no settings.json, no userData paths.
      - `audio/` directory is also gitignored (it lives under userData, but
        belt and braces — add it to .gitignore if a stray dev path leaks in).
    Then VDOAV5 will verify and Aliff will give the commit go-ahead.

F2. Don't refactor anything outside Phase 1.4 scope. No surprise dependency
    bumps. No design-token changes. The pipeline stepper still has the same
    shape (we're populating the existing "Voice" step, not adding a new one).

============================================================
ACCEPTANCE — Phase 1.4 is done when ALL of these are true:
============================================================
  1. Settings shows a "Voice & Audio" group with provider dropdown (MiMo
     default), MiMo + ElevenLabs key rows + status pills, and voice/model/
     format pickers for MiMo. WaveSpeed key remains accessible (don't break
     existing flow). `mimo` is in the secret allow-list.
  2. The MiMo "Test connection" button works against Aliff's real key (he'll
     test it). Wrong key shows "Invalid key"; unreachable shows network msg.
     ElevenLabs/WaveSpeed have NO active test in this phase.
  3. In the Script Editor, each section shows a voice status chip and the
     correct buttons. Generating one section produces audible MP3/WAV that
     plays inline. Regenerate replaces it. Clear removes it. The audio
     persists across app restarts.
  4. "Generate Voice for All Sections" runs sequentially, persists after each,
     and the script status advances to "Voice Ready" when every section is ready.
  5. Selecting an English voice with a Bahasa Malaysia script triggers the
     mismatch warning above the list AND on the section button tooltip;
     warning does NOT block generation.
  6. Script editor language default reads from Settings (or noted as deferred).
  7. No secrets in git. `audio/` dir handling is correct (deleted with script,
     individually replaceable). `npm run build` is clean.
  8. `git status` is clean after the phase except for the staged Phase 1.4
     files. STOP before committing — VDOAV5 will check, then Aliff approves.

REPORT BACK with:
  - The exact MiMo TTS request body you settled on (B2) and what you used for
    the read-only test probe (B3).
  - The renderer playback strategy you chose (D3, a/b/c) and why.
  - The list of new/changed files.
  - Output of `npm run build` (last ~20 lines).
  - Output of `git status` and `git diff --cached --stat`.
  - Anything you decided unilaterally — with "I decided X because Y".
  - Anything blocked or that you skipped, with reasons.

>>> END
