# AV5LiveStudio — Context Index (READ ME FIRST)

This Context folder is the brain of the AV5LiveStudio project. Anyone (Aliff,
VDOAV5, OpenCode, Codex) should read the relevant files here before working.

Project root: /Users/videoavenys/VDOAV5/Vibecode/AV5LiveStudio/
Platform: macOS, single user (Aliff), internal Avenys use.

------------------------------------------------------------
## The files (read in this order)

  00_PROJECT_OVERVIEW.md     What this app is, why, the big decisions, scope.
                             >>> START HERE.

  01_APP_ARCHITECTURE.md     Technical map: 2 processes, OBS, AI layer, data
                             model, security. For OpenCode + Codex.

  02_UI_CONTEXT.md           What the app looks like: screens, design feel,
                             status language, visual QA checklist.

  03_PROGRESS_TRACKER.md     LIVE status board. Where we are now, what's done,
                             decision log. VDOAV5 updates this each phase.

  04_FRAMEWORK_SYSTEM.md     Code conventions, folder structure, security,
                             storage, git, definition of done. For builders.

  05_PRODUCT_WORKFLOW.md     How Aliff actually uses the app, step by step.
                             The user-story reference.

  06_CLEAN_ROOM_RULES.md     MANDATORY. Never copy the competitor; forbidden
                             words; safe vs unsafe; pre-commit guard.

  07_AGENT_WORKFLOW.md       How the 4 of us work: the build->QA->approve loop.
                             The process contract.

  08_VERSIONS_ROADMAP.md     v1->v4, each with phases. The big plan.

  09_DESIGN_SYSTEM.md        The visual identity as exact tokens (Google
                             DESIGN.md format). Dark Linear-style base, champagne
                             gold accent, pipeline-stepper + status-chip specs,
                             media-hero live screen. Lint-passed (0 errors, WCAG
                             AA contrast). OpenCode builds to this; Codex checks
                             against it in visual QA.

------------------------------------------------------------
## Quick facts (the locked decisions)

  - macOS only, single user, no login, no billing, no backend, no database
  - First product type: SKINCARE
  - v1 output: local preview + OBS streaming (StartStream) (TikTok in v2)
  - v1 includes real avatar (HeyGen) + real voice (ElevenLabs) — Aliff has credits
  - Languages: English + Bahasa Malaysia
  - Streaming engine: a separate OBS Studio, driven over obs-websocket
  - AI is cloud: OpenAgentic (script), ElevenLabs (voice), HeyGen (avatar)
  - The SCRIPT is the center of the app — build it first
  - DESIGN: dark premium (Linear-style) + champagne gold accent; pipeline
    stepper is the spine of the UI. See 09_DESIGN_SYSTEM.md for exact tokens.
  - CLEAN ROOM: learn ideas, never copy code/names. Forbidden words enforced.

------------------------------------------------------------
## The team & loop (short version)

  Aliff    = owner/approver/tester       OpenCode = builder
  VDOAV5   = orchestrator/planner/QA     Codex    = visual QA reviewer

  Loop: discuss -> VDOAV5 writes build prompt -> OpenCode builds ->
        VDOAV5 light QA -> VDOAV5 writes QA prompt -> Codex visual QA ->
        VDOAV5 reviews -> Aliff approves -> commit -> next phase.
  Nothing commits without Aliff's approval. See 07_AGENT_WORKFLOW.

------------------------------------------------------------
## Where we are

  See 03_PROGRESS_TRACKER.md for live status.
  At creation: planning done, code not started. Next = Phase 1.0 (skeleton),
  when Aliff says go.

------------------------------------------------------------
## The research source (ideas only)

  ~/Desktop/BocaLive Final Research/  (READ-ONLY, competitor study)
  Use the IDEAS. Never copy code, names, paths, or text. See 06_CLEAN_ROOM_RULES.
  NEVER give those file paths to OpenCode or Codex.
