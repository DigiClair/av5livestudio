# AV5LiveStudio — Product Workflow

This file describes HOW Aliff actually uses the app to produce a live broadcast,
step by step, in plain language. It is the "user story" reference. It tells
OpenCode what the flow must achieve and Codex what to click through.

Read with 02_UI_CONTEXT (the screens) and 01_APP_ARCHITECTURE (what happens behind).

------------------------------------------------------------
## 1. The full v1 workflow (what Aliff does)

STEP 1 — One-time setup (Settings screen)
  - Aliff opens Settings.
  - Enters his API keys: OpenAgentic, ElevenLabs, HeyGen. Saved to Keychain.
  - Enters OBS connection info, clicks "Test connection" -> green = good.
  - Picks default language (English or Bahasa Malaysia) and a default voice.
  -> He only does this once.

STEP 2 — Add a skincare product (Product Library)
  - Aliff clicks "Add Product".
  - Fills structured fields (not one big text box):
      name, key benefits, ingredients, texture, how to use,
      who it's for, who should avoid, ALLOWED claims, BLOCKED claims,
      disclaimer, price, product images.
  - Saves. The product is now reusable knowledge.

STEP 3 — Generate a script (Script Editor)
  - Aliff creates a new script, picks the product + which sections he wants
    (welcome, intro, benefit, proof, offer, cta, closing).
  - Picks language (EN / BM), a voice, and an avatar.
  - Clicks "Generate Script (AI)".
  - The app calls OpenAgentic and fills the sections with live-selling copy
    (casual spoken host style, brand-safe, no medical overclaims).
  - Status chip moves: Draft -> Generated.

STEP 4 — Edit & approve the script
  - Aliff reads each section, edits wording, reorders sections by dragging.
  - He can preview the voice of any single line.
  - When happy, he's ready to make the audio.

STEP 5 — Generate voice (ElevenLabs)
  - Aliff clicks "Generate Voice".
  - The app turns each section's text into audio.
  - If the language and voice don't match (e.g. Malay text + English voice),
    the app WARNS before spending credits.
  - Status chip: Generated -> Voice Ready.

STEP 6 — Generate avatar (HeyGen)
  - Aliff clicks "Generate Avatar".
  - The app sends the script + voice to HeyGen and builds the avatar.
  - A clear "Building avatar..." progress shows; he can cancel.
  - Status chip: Voice Ready -> Avatar Ready.

STEP 7 — Build the studio scene (OBS)
  - Aliff opens the Studio screen.
  - The app tells OBS to build a 9:16 scene: avatar + product card + background.
  - The live preview shows the composed result.
  - Status chip: Avatar Ready -> Ready to Go Live.

STEP 8 — Go live (preview + virtual camera)
  - Aliff clicks "Start Preview" to watch it.
  - Clicks "Go Live (Virtual Camera)" to output it as a camera other apps can use
    (e.g. for recording or testing in TikTok later).
  - In v2, this becomes a real RTMP push to TikTok with live comments.

------------------------------------------------------------
## 2. The script-first principle (why the order matters)

The script is the center. Everything flows FROM it:
  product knowledge -> script -> voice -> avatar -> on-screen visuals.
Build and approve the script before spending money on voice/avatar. The app
enforces this order through the status chip (you can't "Go Live" from "Draft").

------------------------------------------------------------
## 3. Skincare claim-safety rule (brand + legal critical)

When generating a skincare script, the app MUST:
  - Use only the ALLOWED claims Aliff entered for the product.
  - Never produce BLOCKED claims (medical cures, guaranteed results, etc.).
  - Include the product disclaimer where appropriate.
This is baked into the prompt template's safety_rules. It protects Avenys.

------------------------------------------------------------
## 4. Money-awareness (Aliff has credits, but they're finite)

  - Voice and avatar generation cost ElevenLabs/HeyGen credits.
  - The app should make it clear when an action will spend credits.
  - The script step (text) is cheap; voice/avatar are the expensive steps.
  - So: get the script right FIRST, then generate voice, then avatar last.

------------------------------------------------------------
## 5. What "good" looks like for v1 (the demo target)

Aliff can, in one sitting:
  enter a skincare product -> generate a Malay or English script ->
  edit it -> make the voice -> make the avatar -> see the avatar reading
  the script live in a 9:16 preview -> output it to a virtual camera.

If that works smoothly end-to-end, v1 is a success and we move to v2.

------------------------------------------------------------
## 6. Workflow steps NOT in v1 (so we stay focused)

  - Real TikTok streaming + live comments + AI replies     -> v2
  - Manual reply override / Live Director control room      -> v2
  - Custom avatar training, voice cloning                   -> v3
  - Multi-language side-by-side, jewelry macro templates    -> v3
  - Multi-room, 24/7 unattended auto-broadcast              -> v4
