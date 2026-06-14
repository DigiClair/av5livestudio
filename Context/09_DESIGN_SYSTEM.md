---
version: alpha
name: AV5LiveStudio
description: Quiet-luxury dark workflow studio for Avenys AI live commerce. Precision dark UI (Linear-grade) with a champagne-gold accent and a cinematic media-hero live preview (Runway-grade).
colors:
  primary: "#C9A86A"
  accent: "#C9A86A"
  accentHover: "#D9BC82"
  accentMuted: "#7A6B45"
  bg: "#08090A"
  surface: "#0F1011"
  surfaceElevated: "#191A1B"
  surfaceHover: "#28282C"
  textPrimary: "#F5F3EF"
  textSecondary: "#C7C4BD"
  textMuted: "#8A8780"
  textFaint: "#8A857B"
  border: "#23252A"
  borderSubtle: "#1A1B1D"
  statusLive: "#E0654E"
  statusReady: "#7FB890"
  statusWorking: "#C9A86A"
  danger: "#E0654E"
typography:
  display:
    fontFamily: Inter
    fontSize: 3rem
    fontWeight: 600
    lineHeight: 1.0
    letterSpacing: "-0.045em"
  h1:
    fontFamily: Inter
    fontSize: 2rem
    fontWeight: 600
    lineHeight: 1.13
    letterSpacing: "-0.022em"
  h2:
    fontFamily: Inter
    fontSize: 1.5rem
    fontWeight: 500
    lineHeight: 1.33
    letterSpacing: "-0.018em"
  h3:
    fontFamily: Inter
    fontSize: 1.25rem
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: "-0.015em"
  body-lg:
    fontFamily: Inter
    fontSize: 1.125rem
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "-0.01em"
  body-md:
    fontFamily: Inter
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: Inter
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: Inter
    fontSize: 0.75rem
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.04em"
  mono:
    fontFamily: JetBrains Mono
    fontSize: 0.8125rem
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: 4px
  md: 6px
  lg: 12px
  xl: 22px
  pill: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 40px
  xxl: 64px
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "#08090A"
    rounded: "{rounded.md}"
    padding: 12px
  button-primary-hover:
    backgroundColor: "{colors.accentHover}"
    textColor: "#08090A"
  button-ghost:
    backgroundColor: "{colors.surfaceElevated}"
    textColor: "{colors.textSecondary}"
    rounded: "{rounded.md}"
    padding: 12px
  button-ghost-hover:
    backgroundColor: "{colors.surfaceHover}"
    textColor: "{colors.textPrimary}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "#08090A"
    rounded: "{rounded.md}"
    padding: 12px
  card:
    backgroundColor: "{colors.surfaceElevated}"
    textColor: "{colors.textPrimary}"
    rounded: "{rounded.lg}"
    padding: 24px
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.textPrimary}"
    rounded: "{rounded.md}"
    padding: 12px
  step-active:
    backgroundColor: "{colors.accent}"
    textColor: "#08090A"
    rounded: "{rounded.pill}"
    padding: 8px
  step-complete:
    backgroundColor: "{colors.surfaceElevated}"
    textColor: "{colors.accent}"
    rounded: "{rounded.pill}"
    padding: 8px
  step-locked:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.textFaint}"
    rounded: "{rounded.pill}"
    padding: 8px
  chip-live:
    backgroundColor: "{colors.statusLive}"
    textColor: "#08090A"
    rounded: "{rounded.pill}"
    padding: 4px
  chip-ready:
    backgroundColor: "{colors.statusReady}"
    textColor: "#08090A"
    rounded: "{rounded.pill}"
    padding: 4px
---

## Overview

AV5LiveStudio is a desktop control room for Avenys AI live commerce. Its job is
to carry one operator (Aliff) calmly through a long pipeline — Product → Script →
Voice → Avatar → Studio → Live — without ever losing the sense of "where am I and
what's next."

The visual identity is **quiet luxury, engineered**. Two references shaped it:

- **Linear** for the tool chrome: a near-black canvas where content emerges from
  darkness, precise type, whisper-thin borders, and ONE accent reserved for the
  active step and primary action. This is what makes a long workflow feel
  controlled instead of overwhelming.
- **Runway** for the live screen: when the broadcast preview is on, the interface
  retreats to near-invisible and the 9:16 media becomes the hero.

The accent is **champagne gold (#C9A86A)** — not a dev-tool violet. It signals
the Avenys premium jewelry/skincare world: warm, refined, expensive, restrained.
Gold is used sparingly: the active pipeline step, the primary button, and key
"this is done" confirmations. Everywhere else is a warm grayscale on near-black.

Principle: the UI is invisible until it needs to speak. Darkness is the
whitespace. Gold is the only voice raised above a whisper.

## Colors

The palette is a warm grayscale on near-black, with a single champagne-gold
accent and three functional status colors.

**Surfaces (luminance stepping for depth, never bright)**
- **bg (#08090A):** the deepest canvas — app background, the "whitespace."
- **surface (#0F1011):** panels, sidebars, input fields.
- **surfaceElevated (#191A1B):** cards, dropdowns, the script section list.
- **surfaceHover (#28282C):** hover state for elevated elements.

**Text (warm, never pure white — pairs with the gold)**
- **textPrimary (#F5F3EF):** headings and core text. Warm off-white, easy on the
  eyes across a long live session.
- **textSecondary (#C7C4BD):** body text, descriptions.
- **textMuted (#8A8780):** metadata, placeholders, de-emphasized labels.
- **textFaint (#5E5C57):** disabled states, timestamps, locked pipeline steps.

**Accent (champagne gold — the one raised voice)**
- **accent (#C9A86A):** the active pipeline step, primary buttons, key confirmations.
- **accentHover (#D9BC82):** hover on gold elements.
- **accentMuted (#7A6B45):** completed-but-inactive accents, dim gold detail.

**Borders (structure without noise)**
- **border (#23252A):** standard separations on dark surfaces.
- **borderSubtle (#1A1B1D):** the quietest divisions.

**Status (functional, used only on chips and the live indicator)**
- **statusReady (#7FB890):** a calm sage green — "ready to go live."
- **statusWorking (#C9A86A):** gold — an AI job is running (writing/voicing/building).
- **statusLive / danger (#E0654E):** coral red — LIVE/recording, and destructive
  actions (Stop, PANIC, delete). Red appears ONLY for live-state and danger.

## Typography

One typeface does the work: **Inter** (clean, geometric, free on Google Fonts),
with **JetBrains Mono** for technical/status readouts (frame rate, bitrate, IDs).
Variety comes from size, weight, and tracking — not from switching fonts.

- **display / h1 / h2 / h3:** weights 500–600, tight negative letter-spacing at
  large sizes (-0.045em at 3rem easing toward 0 by h3). Headlines read as
  engineered, not decorative.
- **body-lg / body-md / body-sm:** weight 400, relaxed line-height (1.5–1.6) for
  comfortable reading of generated scripts.
- **label:** 0.75rem, weight 500, uppercase with positive tracking (0.04em) — the
  navigational signposts that mark pipeline stages and section headers.
- **mono:** JetBrains Mono for any number or technical value, so live telemetry
  stays legible and unambiguous.

Optional refinement (not required for v1): a serif display face (e.g. Fraunces)
may be used for marketing/splash surfaces only. The app interior stays all-Inter.

## Layout

8px spacing base: 4 / 8 / 16 / 24 / 40 / 64. Section rhythm uses 24–64px so the
long pipeline breathes and never feels cramped.

The app is a fixed desktop window with three persistent regions:
- **Top: the pipeline stepper** — always visible. Shows all six stages (Product,
  Script, Voice, Avatar, Studio, Live) as a horizontal track. The current stage
  is gold; completed stages show a gold check on an elevated surface; locked
  stages are faint. This bar is the single most important navigational element —
  it answers "where am I" at all times.
- **Center: the work area** — changes per stage (product form, script editor,
  studio canvas).
- **Right (studio only): script + controls rail.**

Max comfortable content width ~1200px for forms and editors; the Studio preview
goes edge-to-edge (cinema-wide) when live.

## Elevation & Depth

On a dark canvas, dark shadows are invisible, so depth comes from **background
luminance stepping**, not drop shadows:

- **Level 0 — canvas:** bg (#08090A), flat.
- **Level 1 — panel:** surface (#0F1011).
- **Level 2 — card/dropdown:** surfaceElevated (#191A1B) + 1px border (#23252A).
- **Level 3 — floating (modals, command menu):** surfaceHover (#28282C) + a soft
  dark shadow (rgba(0,0,0,0.5)) ONLY here, where it reads against the backdrop.

Deeper = darker; elevated = slightly lighter. Keep shadows out of everyday UI.

## Shapes

Subtly rounded, never pill-shaped except for true pills:
- **sm 4px:** inline tags, tiny controls.
- **md 6px:** buttons, inputs — the workhorse radius.
- **lg 12px:** cards, panels, the studio preview frame.
- **xl 22px:** large feature panels.
- **pill 9999px:** pipeline step nodes and status chips only.

The 9:16 live-preview frame uses lg (12px) corners so it reads as a premium
device screen, not a raw video element.

## Components

- **button-primary:** champagne gold background, near-black text — the single
  high-emphasis action per screen (Generate, Go Live, Save & Continue). Hover
  lightens to accentHover. Never put two gold buttons on one screen.
- **button-ghost:** elevated-surface background, secondary text — for all
  secondary actions. The default button. Hover lifts to surfaceHover.
- **button-danger:** coral background — Stop / PANIC / Delete only. Always asks
  for confirmation on destructive use.
- **card:** elevated surface, 12px radius, 24px padding — product cards, script
  sections, settings groups.
- **input:** panel-surface background, 6px radius — text fields and selects.
  Saved API keys render as masked dots, never plain text.
- **step-active / step-complete / step-locked:** the three states of a node in
  the top pipeline stepper. Active = gold fill + dark text. Complete = elevated
  surface + gold check/text. Locked = panel surface + faint text, not clickable
  until prerequisites are met (mirrors the script status gate:
  Draft → Generated → Voice Ready → Avatar Ready → Ready to Go Live).
- **chip-ready / chip-live:** small status pills. Ready = sage green. Live =
  coral with a subtle pulse. A "working" chip uses gold with a spinner.

## Do's and Don'ts

### Do
- Keep the pipeline stepper visible at all times — it is the spine of the app.
- Reserve champagne gold for the active step, the one primary action, and "done"
  confirmations. Restraint is what makes it read as luxury.
- Use warm off-white (#F5F3EF) for text, never harsh pure white.
- Build depth with background luminance steps, not shadows (except floating modals).
- Let the live preview dominate on the Studio screen — shrink the chrome when live.
- Use JetBrains Mono for all numbers/telemetry; Inter for everything else.
- Use coral red ONLY for live-state and destructive actions.

### Don't
- Don't use more than one gold (primary) button on a single screen.
- Don't apply gold decoratively — it loses meaning if it's everywhere.
- Don't use bright/solid surfaces or heavy borders — keep the canvas near-black
  and borders whisper-thin.
- Don't use pure white text or drop shadows on standard UI.
- Don't let the operator reach a stage they haven't unlocked — locked steps stay
  faint and disabled.
- Don't introduce a second accent hue; the system is warm grayscale + gold +
  three functional status colors only.
- Don't show raw error codes; pair any status color with a plain-language message.
