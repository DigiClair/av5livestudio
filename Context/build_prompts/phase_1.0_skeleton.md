# OpenCode Build Prompt — Phase 1.0: Project Skeleton

This is the exact prompt to paste into OpenCode for Phase 1.0.
Record kept here per the agent workflow. Result goes back to VDOAV5 for light QA.

============================================================
COPY EVERYTHING BETWEEN THE >>> START and >>> END LINES INTO OPENCODE
============================================================

>>> START

You are building a brand-new macOS desktop app called AV5LiveStudio. This is
Phase 1.0: the project skeleton only. Build a safe, clean foundation that runs —
no features yet.

WORKING DIRECTORY (do everything here):
  /Users/videoavenys/VDOAV5/Vibecode/AV5LiveStudio/

READ THESE FILES FIRST (they are the source of truth):
  AGENTS.md                        <- root agent rules, read this first
  Context/README.md
  Context/00_PROJECT_OVERVIEW.md
  Context/01_APP_ARCHITECTURE.md
  Context/04_FRAMEWORK_SYSTEM.md
  Context/06_CLEAN_ROOM_RULES.md
  Context/09_DESIGN_SYSTEM.md

DO NOT OVERWRITE these existing root files (they are hand-authored):
  AGENTS.md, README.md
  For README.md you may ONLY fill in the "Running it" section with the real
  install/run commands once the app builds. Leave everything else intact.

GOAL OF THIS PHASE:
  The app launches on macOS to an empty Home screen in the correct dark +
  champagne-gold look, with safe security settings, the agreed folder structure,
  the design tokens wired in, a clean-room pre-commit guard, and git initialized.
  NO product/script/voice/avatar/OBS/AI features yet — just the foundation.

TECH STACK (use exactly this):
  - electron-vite with the React + TypeScript template (main / preload / renderer split)
  - TypeScript in strict mode
  - Tailwind CSS for styling, with our design tokens as CSS variables / theme
  - Do NOT add a component library yet (shadcn/ui comes in a later phase)

SECURITY REQUIREMENTS (NON-NEGOTIABLE — see Context/04 §3):
  - BrowserWindow webPreferences: contextIsolation: true, nodeIntegration: false,
    sandbox: true
  - The renderer must NOT import Node, fs, or any API SDK directly
  - All future privileged work goes through a typed preload bridge exposed as
    window.av5 (set up the empty bridge now, even though it has no methods yet)
  - No secrets anywhere in code

FOLDER STRUCTURE (create this shape, see Context/04 §2):
  src/main/        Electron main process (entry: index.ts)
  src/preload/     typed preload bridge (index.ts) -> window.av5
  src/renderer/    React UI
    screens/       Home.tsx (the only screen this phase)
    components/     PipelineStepper.tsx
    styles/        tokens.css (the design tokens) + global styles
  types/           shared TypeScript types (start with an empty index.ts)

DESIGN TOKENS (from Context/09_DESIGN_SYSTEM.md — wire these in as the theme):
  bg #08090A, surface #0F1011, surfaceElevated #191A1B, surfaceHover #28282C
  textPrimary #F5F3EF, textSecondary #C7C4BD, textMuted #8A8780, textFaint #8A857B
  accent (champagne gold) #C9A86A, accentHover #D9BC82, accentMuted #7A6B45
  border #23252A, borderSubtle #1A1B1D
  statusReady #7FB890, statusWorking #C9A86A, statusLive/danger #E0654E
  Font: Inter (UI), JetBrains Mono (numbers/telemetry). Load from Google Fonts.
  Radius: sm 4 / md 6 / lg 12 / xl 22 / pill 9999. Spacing base 8px.

WHAT THE HOME SCREEN SHOWS THIS PHASE:
  - Full dark canvas (#08090A), warm off-white text
  - App title "AV5LiveStudio" and a one-line subtitle
  - A STATIC pipeline stepper across the top showing the six stages in order:
      Product -> Script -> Voice -> Avatar -> Studio -> Live
    The first stage "Product" is the active state (champagne gold fill, dark
    text); the rest are "locked" (faint). This stepper is VISUAL ONLY this phase
    — no clicking, no navigation logic. It exists to prove the design tokens and
    establish the app's spine.
  - An empty-state area below saying something like "No live rooms yet."
  This must visually match the dark + champagne-gold identity in Context/09.

CLEAN-ROOM RULES (MANDATORY — see Context/06):
  - This app must contain NONE of these words anywhere in code, file names,
    comments, commits, or UI text:
      bhb, boltcut, bocalive, sjzn, yzero, bhbcode, bhbapp,
      ai-live-studio-i18n, ailivestudioi18nlogin, bhb-session-token,
      bhb-client-info, bhb-api-auth, @bhb-frontend, and "ai_live" as a path/prefix
  - Write everything from scratch with our own naming.

CLEAN-ROOM DAY-1 FILES TO CREATE:
  - LICENSING.md         (proprietary; note OBS will be a separate process later)
  (README.md and AGENTS.md already exist at root — do NOT recreate them; see the
   "DO NOT OVERWRITE" note above.)
  - CLEAN_ROOM_NOTES.md  (the forbidden-words rule + that the guard enforces it)
  - .gitignore           (node_modules, dist, build output, .env, secrets, OS files)
  - .githooks/pre-commit (a shell script grep guard — see next)

PRE-COMMIT GREP GUARD (.githooks/pre-commit):
  - On commit, grep the STAGED changes (case-insensitive) for the forbidden words
    above. If any match, print which file/word and REJECT the commit (exit 1).
  - IMPORTANT EXCEPTION: skip the Context/ folder and the .githooks/ folder and
    CLEAN_ROOM_NOTES.md when scanning, because those legitimately list the
    forbidden words in order to ban them. (Scan everything else.)
  - Make it executable and wire it up:  git config core.hooksPath .githooks

GIT:
  - git init, set hooksPath to .githooks
  - Make ONE initial commit of the skeleton (the guard must pass on it)
  - Commit message: "Phase 1.0: project skeleton"

VERIFY BEFORE YOU REPORT BACK (actually run these):
  1. The app builds and launches on macOS (the electron-vite dev command).
  2. The Home screen renders the dark canvas + champagne-gold active step +
     the static 6-stage pipeline stepper, with no errors in the terminal or the
     devtools console.
  3. Confirm the security settings are active (contextIsolation true,
     nodeIntegration false, sandbox true) and window.av5 exists in the renderer.
  4. Test the guard: a commit containing a forbidden word is REJECTED; a clean
     commit is ALLOWED. (Then leave only the clean initial commit.)
  5. git log shows the initial commit.

REPORT BACK with:
  - The final folder tree you created
  - The exact commands to install deps and run the app (so it can be re-run)
  - Confirmation of each of the 5 verification steps above (what you saw)
  - Anything you changed from this spec and why
  - Any blockers or decisions you had to make

Do not start any later phase. Stop after Phase 1.0 is verified.

>>> END

============================================================
AFTER OPENCODE FINISHES
============================================================
Aliff: copy OpenCode's full reply and paste it back to VDOAV5 (me).
I will do light QA against the plan (structure, security, clean-room, design),
then write the Codex visual-QA prompt before we commit/approve this phase.
