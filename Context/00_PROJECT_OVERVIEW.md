# AV5LiveStudio — Project Overview

Owner: Muhamad Aliff (DigiClair) — content creator / videographer at Avenys
Assistant / Orchestrator: VDOAV5 Agent
Builder: OpenCode
QA Reviewer: Codex (focus on visual QA, can open + click the app)
Created: 2026-06-14
Platform target: macOS (single user — Aliff only, internal Avenys use)

------------------------------------------------------------
## 1. What this app is (one paragraph)

AV5LiveStudio is a macOS desktop app that lets Aliff run an AI-hosted live
shopping broadcast for Avenys. He picks an AI avatar, enters Avenys product
info (skincare first), the app generates a live-selling script, turns it into
voice, drives an AI avatar that reads the script, and outputs the result to a
local preview and a virtual camera (and later to TikTok / Shopee / Lazada).
It is Aliff's personal "live studio control room" — not a public product.

------------------------------------------------------------
## 2. Why we are building it

Avenys wants AI-hosted live commerce for its skincare and jewelry brands.
Instead of paying for a closed third-party tool, we build our own, tailored to
Avenys brand direction (quiet luxury, premium, product-first), in Aliff's own
languages (English + Bahasa Malaysia), fully under Avenys control.

------------------------------------------------------------
## 3. The 3 settled architecture decisions

1. STREAMING ENGINE = a separate, unmodified OBS Studio, driven over
   obs-websocket. Our code never modifies or links OBS. OBS does all the
   heavy video work (compositing, encoding, RTMP push, virtual camera).

2. AI IS SERVICE-BASED. The desktop app does not run AI models locally.
   It calls cloud APIs directly:
     - Script + translation  -> OpenAgentic (LLM)
     - Voice / TTS            -> ElevenLabs (Aliff has credits)
     - AI avatar              -> HeyGen (Aliff has credits)

3. THE SCRIPT IS THE CENTER OF THE APP. The script drives everything: avatar
   speech, voice, on-screen product cards, and (later) comment replies. We
   build the script + product-knowledge system FIRST. This is where Avenys
   differentiates for skincare/jewelry.

------------------------------------------------------------
## 4. What is SIMPLIFIED because it is single-user internal

Because only Aliff uses this, on his own Mac, we DROP:
  - No user login / accounts / OAuth
  - No payment / billing / credit system
  - No cloud backend server
  - No database (use local JSON files instead)
  - No multi-user, no SaaS concerns

The app is a self-contained desktop tool. API keys live in the macOS Keychain
(via Electron safeStorage), entered once in a Settings screen.

------------------------------------------------------------
## 5. Scope by version (see VERSIONS_ROADMAP for phases)

  v1  MVP DEMO    — one avatar reads a skincare script, shown in local preview
                    + virtual camera. (Real avatar + real voice included.)
  v2  INTERACTION — live comment ingest + AI auto-reply + Live Director console
                    + push to real TikTok.
  v3  ADVANCED    — custom avatars, voice cloning, multilingual SEA scripts,
                    jewelry templates.
  v4  SCALE       — self-host AI models, multi-room, 24/7 unattended broadcast.

------------------------------------------------------------
## 6. First-version focus (locked decisions)

  - First product type:   SKINCARE (Avenys London / Avenys Vitalicia)
  - First output:         LOCAL PREVIEW + VIRTUAL CAMERA (TikTok comes in v2)
  - Avatar in v1:         YES (HeyGen) — credits ready
  - Voice in v1:          YES (ElevenLabs) — credits ready
  - Languages:            English + Bahasa Malaysia
  - Billing/login:        NONE

------------------------------------------------------------
## 7. The team & how we work (see AGENT_WORKFLOW for detail)

  Aliff   = product owner. Decides, approves, tests, supplies keys/accounts.
  VDOAV5  = orchestrator. Plans, writes build prompts, light QA, keeps it
            on-plan, translates everything to plain language.
  OpenCode= builder. Writes the code.
  Codex   = QA reviewer. Deep checks, especially visual QA (opens the app).

Nothing is committed until Aliff approves a phase.

------------------------------------------------------------
## 8. Critical rule: CLEAN ROOM

The research docs in ~/Desktop/BocaLive Final Research study a COMPETITOR app.
We use the IDEAS only. We never copy its code, file paths, names, or text.
Forbidden words in our code/commits: bhb, boltcut, bocalive, sjzn, yzero,
ai-live-studio-i18n, and "ai_live" as a URL prefix. See CLEAN_ROOM_RULES.md.
This rule is mandatory for every OpenCode and Codex prompt.

------------------------------------------------------------
## 9. Where things live

  Project root:  /Users/videoavenys/VDOAV5/Vibecode/AV5LiveStudio/
  Context docs:  .../AV5LiveStudio/Context/   (these planning files)
  Source code:   .../AV5LiveStudio/  (created in Phase 1.0)
  Research:      ~/Desktop/BocaLive Final Research/  (READ-ONLY, ideas only)
