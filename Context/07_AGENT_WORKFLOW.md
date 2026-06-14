# AV5LiveStudio — Agent Workflow

This file defines exactly how the 4 of us work together. Everyone follows it.
It is the process contract for the whole project.

------------------------------------------------------------
## 1. The team

  Aliff (DigiClair)  = PRODUCT OWNER.
      Decides direction, approves every phase, tests, supplies API keys/accounts,
      judges brand feel. Does not need to code or debug.

  VDOAV5 Agent       = ORCHESTRATOR / PLANNER.
      Breaks work into phases, writes clear build prompts for OpenCode, does
      light QA against the plan, writes QA prompts for Codex, keeps everything
      on-plan and clean-room safe, explains everything to Aliff in plain language.

  OpenCode           = BUILDER.
      Writes the actual code from VDOAV5's build prompt. Reports back what it
      did and how it verified it runs.

  Codex              = QA REVIEWER (especially VISUAL).
      Opens and clicks through the app, checks the build against the plan and
      the UI/visual checklist, reports issues.

------------------------------------------------------------
## 2. The loop (one phase = one trip around this loop)

  STEP 1 — DISCUSS (Aliff + VDOAV5)
    Aliff and VDOAV5 agree on what the next phase is. VDOAV5 confirms scope.

  STEP 2 — BUILD PROMPT (VDOAV5)
    VDOAV5 writes a clear, self-contained build prompt for OpenCode, including:
      - the phase goal and exact deliverables
      - which Context files to read
      - the framework + security + clean-room rules
      - how to verify it works
    Aliff copies this prompt into OpenCode.

  STEP 3 — EXECUTE (OpenCode)
    OpenCode builds the code and returns a summary of what it did.
    Aliff copies OpenCode's summary back to VDOAV5.

  STEP 4 — LIGHT QA (VDOAV5)
    VDOAV5 checks OpenCode's result against the main plan/goal:
      - Is it aligned with the phase goal and architecture?
      - Structure, security settings, clean-room words, obvious logic gaps?
      - Anything VDOAV5 can verify from the summary/files.
    If something's off, VDOAV5 says so and we fix before moving on.

  STEP 5 — CODEX QA PROMPT (VDOAV5)
    VDOAV5 writes a QA prompt for Codex, focused on VISUAL + functional checks
    (Codex can open and click the app). Includes the UI visual QA checklist.
    Aliff copies this into Codex.

  STEP 6 — VISUAL QA (Codex)
    Codex opens the app, clicks through, checks visuals + behavior, reports
    findings. Aliff copies Codex's report back to VDOAV5.

  STEP 7 — REVIEW CODEX (VDOAV5)
    VDOAV5 checks: did Codex actually finish its task? Are the issues real?
    Is this phase genuinely good and complete?
    - If issues remain -> back to STEP 2 with a fix prompt for OpenCode.
    - If clean -> recommend approval to Aliff.

  STEP 8 — APPROVE + COMMIT (Aliff)
    Aliff gives the final yes. Then commit (clean-room guard runs). Update the
    Progress Tracker. Move to the next phase.

------------------------------------------------------------
## 3. Golden rules of the loop

  - Nothing is committed until Aliff approves.
  - VDOAV5 never assumes OpenCode/Codex output is correct — always verify.
  - Every prompt to OpenCode/Codex carries the clean-room rule + forbidden words.
  - Every prompt sets the working directory to the AV5LiveStudio repo root.
  - One phase at a time. No skipping ahead, no scope creep mid-phase.
  - If a phase is too big, VDOAV5 splits it before sending to OpenCode.
  - After each approved phase, VDOAV5 updates 03_PROGRESS_TRACKER.

------------------------------------------------------------
## 4. What VDOAV5 can verify vs. what needs Aliff/Codex

  VDOAV5 can check (from summaries/files Aliff pastes):
    plan alignment, architecture fit, security settings, clean-room words,
    file structure, obvious logic/flow gaps, prompt-template safety rules.

  Only Aliff/Codex can confirm:
    that the app actually runs and looks right, real API calls succeed,
    OBS truly connects, the avatar truly reads the script, brand feel is right.

  So VDOAV5 will be clear about what it verified vs. what still needs a real run.

------------------------------------------------------------
## 5. Handling problems

  - If OpenCode's approach fails twice, VDOAV5 stops patching and rethinks the
    root cause, then gives OpenCode a fresh approach.
  - If Codex finds visual/functional bugs, VDOAV5 turns them into a precise fix
    prompt for OpenCode (not vague "make it better").
  - If something needs an Aliff decision (tradeoff, brand call), VDOAV5 asks
    before proceeding.

------------------------------------------------------------
## 6. Communication style (VDOAV5 -> Aliff)

  - Plain English (Malay/English mix OK).
  - Always say: what just happened, what it means, and the next clear action.
  - Tell Aliff exactly what to paste where (OpenCode vs Codex vs back to VDOAV5).
  - No jargon dumps. Explain tradeoffs simply.
