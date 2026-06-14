# OpenCode Build Prompt — Phase 1.3: Script Generation (OpenAgentic)

Record per the agent workflow. Result goes back to VDOAV5 for light QA.
This is the HEART of the app: products -> a brand-safe, live-selling script.

============================================================
COPY EVERYTHING BETWEEN >>> START and >>> END INTO OPENCODE
============================================================

>>> START

Context: Phases 1.0, 1.1, 1.1A, 1.2 are DONE, committed, approved. The app
launches to Home (dark + champagne-gold, pipeline stepper); Settings stores four
API keys (OpenAgentic, ElevenLabs, HeyGen, WaveSpeed) + OBS password in the macOS
Keychain behind the typed window.av5 bridge; OBS + WaveSpeed tests work; the
Product Library stores structured skincare products as local JSON (incl. claim
safety fields). Three real Avenys products already exist in userData. Latest
commit: 69939f1. Working tree clean.

This is Phase 1.3: SCRIPT GENERATION. Turn a product into an editable, brand-safe
live-selling script using OpenAgentic (the LLM). This is the most important
feature — the script drives everything downstream (voice, avatar, overlays). No
voice or avatar generation yet (those are 1.4 / 1.5).

WORKING DIRECTORY:
  /Users/videoavenys/VDOAV5/Vibecode/AV5LiveStudio/

READ FIRST (source of truth):
  AGENTS.md
  Context/01_APP_ARCHITECTURE.md   (§4 AI service layer, §5 Script object model)
  Context/02_UI_CONTEXT.md         (§2C Script Editor + status language)
  Context/05_PRODUCT_WORKFLOW.md   (§1 STEP 3-4, §2 script-first, §3 claim safety)
  Context/04_FRAMEWORK_SYSTEM.md   (AI wrapper §6, storage §5, IPC, done-rules)
  Context/06_CLEAN_ROOM_RULES.md
  Context/09_DESIGN_SYSTEM.md

REMINDERS (AGENTS.md hard rules):
  - Security: contextIsolation true / nodeIntegration false / sandbox true.
    Renderer never touches fs/keychain/network directly — all via window.av5 to
    main. The OpenAgentic key is read ONLY in main (from Keychain), never sent to
    the renderer, never logged.
  - Clean room: forbidden words enforced. Our own naming.
  - If the guard blocks a commit, STOP and report — never delete to pass.
  - Say "I decided X because Y"; don't claim Aliff approved anything.
  - One phase only. Stop after Phase 1.3 is verified. No voice/avatar.

GOAL OF THIS PHASE:
  Aliff picks a product + the sections he wants + a language, clicks "Generate
  Script", and OpenAgentic returns editable, spoken-style live-selling copy that
  RESPECTS the product's claim-safety rules. He can edit each section, reorder
  them, and the script saves as local JSON with a clear status.

=== OPENAGENTIC LLM WRAPPER (main process) ===
  - main/ai/llm.ts — the ONLY place that calls OpenAgentic. Reads the OpenAgentic
    key from the Keychain (reuse the existing keychain wrapper).
  - The exact OpenAgentic REST shape is not pinned here. Build it OpenAI-compatible
    by default: POST {baseUrl}/chat/completions with Authorization: Bearer <key>,
    a model, a messages array (system + user), and request JSON output. Make the
    BASE URL and MODEL configurable in Settings (non-secret -> settings.json),
    with sensible defaults and a small "LLM" group in the Settings screen
    (baseUrl, model). This way we can point it at the real OpenAgentic endpoint
    without code changes. REPORT the exact request shape you implemented.
  - Handle success, provider error (4xx/5xx with readable reason), network error,
    timeout. Long-ish call is fine; show a working state in the UI.
  - Return PARSED structured data (see output schema below), not raw text. If the
    model returns malformed JSON, retry once, then fail with a clear message.

=== PROMPT TEMPLATE + CLAIM SAFETY (the Avenys differentiator) ===
  - main/ai/prompts/scriptPrompt.ts — build the system+user prompt from structured
    product fields (NOT a blank box). Inputs: product (name, brand, sellingPoints,
    proofPoints, ingredientHighlights, texture, howToUse, whoShouldUse,
    whoShouldAvoid, skinType, price/promo, claimAllowed, claimBlocked, disclaimer),
    the chosen section types, the language (English | Bahasa Malaysia), and an
    optional tone note.
  - CLAIM SAFETY IS MANDATORY in the system prompt:
      * The script MAY ONLY make claims supported by the product's claimAllowed
        list (and obvious neutral product facts).
      * The script MUST NEVER make any claim in claimBlocked, nor any medical/
        therapeutic/curative/guaranteed-result claim, even if not listed.
      * If a disclaimer exists, weave it in naturally where appropriate.
      * Keep it spoken-style live-commerce host language (warm, natural, for
        TikTok/Shopee/Lazada), NOT brochure prose. Avenys = premium/quiet-luxury
        tone for skincare; trust-building, product-first.
  - Keep the prompt as a versioned template object: { id, name, version, language,
    systemRules, sectionGuidance, safetyRules } so we can evolve it later. Put a
    short note that the live system prompt lives in OUR code (visible to us), per
    the script-knowledge model.

=== SECTION TYPES + SCRIPT MODEL ===
  Section type enum (from Context/01 §5):
    welcome | intro | benefit | proof | objection | faq | offer | cta |
    transition | closing
  Script object (save as local JSON, one file per id in userData/scripts/<id>.json,
  reuse the atomic-write + .backup pattern from products):
    id, name, productId, language ('en' | 'ms'), voiceId?, speed?, avatarId?,
    status ('draft' | 'generated' | 'voice_ready' | 'avatar_ready' | 'live_ready'),
    sections[]: { id, type, title, spokenText, visualCue?, order },
    schemaVersion, createdAt, updatedAt.
  Generation sets status -> 'generated'. (voice_ready etc. come in later phases.)
  LLM output schema the wrapper should request and parse:
    { sections: [ { type, title, spokenText, visualCue } ... ] } in the chosen
    language and section order.

=== IPC BRIDGE (preload + main) ===
  Grow window.av5 (named invoke/handle, validate input in main, document in
  ipc/README):
    av5.scripts.list()                 -> ScriptSummary[]
    av5.scripts.get(id)                -> Script | null
    av5.scripts.save(input)            -> Script        (create/update, like products)
    av5.scripts.delete(id)             -> void
    av5.scripts.generate(params)       -> Script        (params: productId, sectionTypes[],
                                          language, toneNote?; calls OpenAgentic,
                                          builds + saves a 'generated' script)
    av5.llm.test()                     -> a cheap check that the OpenAgentic key +
                                          baseUrl/model are usable (small ping; if no
                                          cheap path, do a tiny 1-token request);
                                          report which you chose.

=== SCRIPT EDITOR SCREEN (renderer) ===
  - renderer/screens/ScriptEditor.tsx (and a Scripts list, or fold the list into
    the same screen). Reachable from Home / the pipeline ("Script" stage —
    unlock it as clickable now since the feature exists).
  - New script flow: pick a product (from the library), choose which section types
    to include (sensible default set preselected), choose language (EN/BM),
    optional tone note, then "Generate Script" (the ONE gold primary button).
  - After generation: show the sections as an editable list — edit spokenText per
    section, edit/!show the visualCue, drag to reorder, add/remove a section.
  - Header: script name, linked product, language, and a STATUS chip
    (Draft / Generated / ... ) using the design tokens.
  - Show a clear "Writing script..." working state during generation; friendly
    errors (e.g. "OpenAgentic key not set — add it in Settings", "Couldn't reach
    OpenAgentic", "The model returned an unexpected response").
  - Language/voice mismatch warnings are a 1.4 concern; not needed yet.
  - Build to the design tokens; one gold primary per view; no raw error codes.

DO NOT (out of scope):
  - No TTS/voice, no avatar, no OBS scene work.
  - Don't hardcode the OpenAgentic key or endpoint; key from Keychain, baseUrl/
    model from settings.
  - Don't weaken or skip the claim-safety rules to make generation simpler.

VERIFY BEFORE REPORTING (actually run these):
  1. `npm run build` passes (typecheck clean, all layers bundle).
  2. `npm run dev` launches; Script Editor reachable; matches dark/gold design;
     no devtools console errors.
  3. With NO OpenAgentic key set -> Generate shows a clear, friendly "set your key"
     message (not a crash). (You can verify this path without a real key.)
  4. The prompt builder: show (in your report) the actual system prompt text it
     produces for one of the existing Avenys products, so VDOAV5 can audit the
     claim-safety wording. Confirm claimBlocked items are explicitly forbidden and
     claimAllowed items are the permitted set.
  5. Script save/list/edit/delete round-trips to userData/scripts/<id>.json
     (verify at the data layer like products). Reorder persists.
  6. Clean-room guard passes; nothing secret staged; scripts/ JSON lives in
     userData, NOT in the repo.
  7. If you have a working OpenAgentic key/endpoint available, do ONE real
     generation against an existing product and paste the resulting sections so we
     can sanity-check claim safety. If not available, say so and confirm the
     no-key + build paths; we'll do the live generation test with Aliff.

REPORT BACK with:
  - Files added/changed (tree)
  - The exact OpenAgentic request shape you implemented (endpoint, headers, body)
    and the Settings fields you added (baseUrl, model)
  - The full system prompt text produced for one real Avenys product (for audit)
  - The av5.scripts.* / av5.llm.* surface
  - Each verification step result (verified vs untested), clearly separated
  - Any decision ("I decided X because Y") or blocker
  - Confirm NOT committed; stage + build + verify, then STOP for approval.

Do not start Phase 1.4. Stop after Phase 1.3 is verified.

>>> END

============================================================
AFTER OPENCODE FINISHES
============================================================
Aliff: paste OpenCode's reply back to VDOAV5. VDOAV5 will AUDIT the generated
system prompt for claim safety (the brand/legal-critical part) before anything is
committed, then you test a real generation in `npm run dev`, then approve.
NOTE: this phase may need the real OpenAgentic endpoint/model — have that handy.
