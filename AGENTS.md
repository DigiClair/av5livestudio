# AGENTS.md — AV5LiveStudio

Read this FIRST. It governs how any AI agent (OpenCode, Codex, or other) works
in this repository. If anything here conflicts with a task instruction, follow
the safest rule and stop to ask.

------------------------------------------------------------
## What this project is

AV5LiveStudio is a macOS desktop app for Avenys AI live commerce. One operator
(Aliff) is carried through a pipeline — Product -> Script -> Voice -> Avatar ->
Studio -> Live — to run an AI-avatar live shopping broadcast. Single user, local,
internal. No backend, no login, no billing, no database.

------------------------------------------------------------
## PRIME DIRECTIVE: read the Context folder before doing anything

The full source of truth lives in  ./Context/ . Read these before writing or
reviewing code:

  Context/README.md                start here — index of everything
  Context/00_PROJECT_OVERVIEW.md   what/why/scope/decisions
  Context/01_APP_ARCHITECTURE.md   technical map, security model, data model
  Context/02_UI_CONTEXT.md         screens + visual QA checklist
  Context/03_PROGRESS_TRACKER.md   LIVE status — where we are right now
  Context/04_FRAMEWORK_SYSTEM.md   code conventions, folder structure, done-rules
  Context/05_PRODUCT_WORKFLOW.md   how the operator uses the app
  Context/06_CLEAN_ROOM_RULES.md   MANDATORY — forbidden words + clean-room law
  Context/07_AGENT_WORKFLOW.md     the build->QA->approve loop (the team process)
  Context/08_VERSIONS_ROADMAP.md   v1->v4 with phases
  Context/09_DESIGN_SYSTEM.md      exact design tokens — build the UI to this
  Context/build_prompts/           the exact prompt for each phase

------------------------------------------------------------
## Working directory

Always operate inside the repo root:
  /Users/videoavenys/VDOAV5/Vibecode/AV5LiveStudio/
Never read from or reference the competitor-research folder on the Desktop (the
"Final Research" study). It is a competitor analysis, off-limits to builders.
See Context/06_CLEAN_ROOM_RULES.md.

------------------------------------------------------------
## Hard rules

1. CLEAN ROOM (mandatory). Never copy a competitor's code, names, paths, or text.
   A list of forbidden words is in Context/06_CLEAN_ROOM_RULES.md and is enforced
   by a git pre-commit guard. Write everything from scratch with our own naming.
   Never put a forbidden word in a normal project file (including this one) — if
   you must discuss the clean-room rule, point to Context/06 instead of quoting
   the words.

2. SECURITY (non-negotiable). The Electron renderer runs with
   contextIsolation:true, nodeIntegration:false, sandbox:true. The renderer never
   touches the filesystem, Keychain, or AI SDKs directly — all privileged work
   goes through the typed preload bridge (window.av5) in the main process. API
   keys live only in the macOS Keychain, never in code, files, or the renderer.

3. ONE PHASE AT A TIME. Do only the phase you were given. Do not start later
   phases. Keep changes small and scoped. See Context/08 + Context/07.

4. VERIFY, DON'T ASSUME. The app must actually run before you report done.
   Report what you actually saw/ran, and clearly separate what you verified from
   what you could not. Do not claim a human "approved" a choice unless they did —
   say "I decided X because Y" instead.

5. NOTHING COMMITS WITHOUT ALIFF'S APPROVAL. The human owner approves each phase
   before it is committed. Follow the loop in Context/07_AGENT_WORKFLOW.md.

6. DON'T DELETE TO PASS. If the pre-commit guard blocks a commit, STOP and report
   the blocker. Never delete or gut a file just to make a commit succeed.

7. DESIGN. Build the UI to the tokens in Context/09_DESIGN_SYSTEM.md: dark
   premium base, champagne-gold (#C9A86A) accent used sparingly, the pipeline
   stepper as the persistent spine.

------------------------------------------------------------
## The team & loop (short)

  Aliff   = owner / approver / tester       OpenCode = builder
  VDOAV5  = orchestrator / planner / QA      Codex    = visual QA reviewer

  discuss -> VDOAV5 writes build prompt -> OpenCode builds -> VDOAV5 light QA ->
  Codex visual QA -> VDOAV5 reviews -> Aliff approves -> commit -> next phase.

Full detail: Context/07_AGENT_WORKFLOW.md.

------------------------------------------------------------
## If you are unsure

Stop and ask rather than guess. Prefer the safe, reversible action. Do not delete
or overwrite files outside your phase's scope. Do not change git config beyond
what your phase prompt specifies.
