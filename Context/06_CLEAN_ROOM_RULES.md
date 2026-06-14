# AV5LiveStudio — Clean Room Rules (MANDATORY)

This rule applies to EVERYONE: Aliff, VDOAV5, OpenCode, Codex.
It must be included or referenced in every build prompt and every QA prompt.

------------------------------------------------------------
## 1. Why this exists

The research docs in  ~/Desktop/BocaLive Final Research/  are a study of a
COMPETITOR app. We are allowed to learn from the IDEAS and architecture in those
docs. We are NOT allowed to copy that app's actual code, file names, API paths,
text, or identifiers. Following this rule keeps AV5LiveStudio legally clean and
provably our own work.

------------------------------------------------------------
## 2. What is SAFE to use (ideas — not copyrightable)

  - Architectural ideas (OBS over websocket, AI server-side, script-centered model)
  - General patterns (async jobs, status states, content-addressed assets)
  - Industry-standard structures (REST, OAuth, RTMP, JSON storage)
  - Our OWN naming, our OWN code written from scratch

## 3. What is FORBIDDEN to copy (copyrightable — never)

  - The competitor's source code, in any form
  - Its exact file/folder structure or file names
  - Its exact API path strings or event names
  - Its UI text / labels / translation strings
  - Its variable names or comments

------------------------------------------------------------
## 4. FORBIDDEN WORDS (must never appear in our code, files, commits, UI)

  bhb        boltcut       bocalive      sjzn       yzero
  bhbcode    bhbapp        ai-live-studio-i18n
  ailivestudioi18nlogin    bhb-session-token        bhb-client-info
  bhb-api-auth             @bhb-frontend
  "ai_live"  as a URL prefix or path segment

If any of these appear anywhere, it is a clean-room violation -> reject and fix.

------------------------------------------------------------
## 5. Our OWN naming (use these instead)

  competitor term            ->   AV5 term
  figure / digital human     ->   avatar
  custom figure              ->   custom avatar
  realtime figure            ->   live avatar
  dubbing                    ->   voice
  live_cast / live_room      ->   broadcast / studio / room
  smart control room         ->   Live Director / Console
  credits / computePower     ->   (not used — single user, no billing)
  ai_live (url prefix)       ->   (we have no backend; n/a)

------------------------------------------------------------
## 6. Rules for delegating to OpenCode and Codex

  - NEVER pass them any file path under ~/Desktop/BocaLive Final Research/
  - NEVER paste competitor source, binaries, or screenshots into their prompts
  - DO pass them: these Context files, public docs (OBS, obs-websocket-js,
    React, Electron, ElevenLabs, HeyGen, OpenAgentic), and our own repo
  - ALWAYS set their working directory to the AV5LiveStudio repo root
  - Tell them the forbidden-words list and that it is enforced at commit time

------------------------------------------------------------
## 7. Pre-commit guard (enforced automatically)

A git pre-commit hook greps staged changes for the forbidden words and REJECTS
the commit if any are found. The same check runs as a manual step before any
version tag. OpenCode sets this up in Phase 1.0.

  Pattern (case-insensitive):
    bhb | boltcut | bocalive | sjzn | yzero | bhbcode | bhbapp |
    ai-live-studio-i18n | ailivestudioi18nlogin | bhb-session-token |
    bhb-client-info | bhb-api-auth | @bhb-frontend

------------------------------------------------------------
## 8. Provenance habit

When we make a non-trivial design decision, we note it in plain terms with a
PUBLIC reason (e.g. "drive OBS via websocket — per OBS public docs"). This shows
our choices came from public knowledge and our own design, not from copying.

------------------------------------------------------------
## 9. One-line summary

Learn from the ideas, write everything ourselves, never copy a line or a name,
keep the forbidden words out, and let the pre-commit guard catch mistakes.
