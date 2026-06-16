# Phase 1.6 Visual QA — Studio Screen

You are QA-testing AV5LiveStudio, a macOS Electron desktop app for Avenys AI live commerce. The app is already running (`npm run dev`). Your job is to click through the Studio flow and verify everything works visually and functionally.

## Context
- App window should already be open on screen
- OBS Studio may or may not be running (check and report)
- The app uses a dark theme with champagne-gold (#C9A86A) accents
- Pipeline stepper is at the top: Product → Script → Voice → Avatar → Studio → Live

## Step-by-step verification

### Step 1: Home screen — Studio button exists
- Look at the app window. You should see "AV5LiveStudio" title.
- Confirm there are THREE buttons visible: "Open Product Library", "Scripts", and "Studio"
- Confirm the "Studio" button is styled as a ghost button (dark surface background, not gold)
- Screenshot

### Step 2: Navigate to Studio
- Click the "Studio" button
- Confirm the app navigates to the Studio screen
- Confirm the pipeline stepper at the top shows "Studio" as the ACTIVE step (gold/champagne accent color on step 5)
- Screenshot

### Step 3: Studio screen — idle state (no session)
- You should see:
  - A "← Back" button at top-left
  - "Studio" heading (h1, large text)
  - A script selector dropdown (says "No script selected" or shows available scripts)
  - A gold "Start Studio Session" button
  - If no scripts have avatar videos ready, you should see a message: "No scripts with avatar videos ready. Generate avatar videos first."
- The "Start Studio Session" button should be disabled if no script is selected
- Screenshot

### Step 4: Check if OBS is running
- Check if OBS Studio is running (look for OBS in the Dock or menu bar, or try `pgrep -x "OBS"` in terminal)
- Report: "OBS is running" or "OBS is NOT running"
- If OBS is not running, note that the remaining steps test the error state

### Step 5: Pipeline stepper navigation
- While on the Studio screen, look at the pipeline stepper
- Steps 1-4 (Product, Script, Voice, Avatar) should be clickable (they have hover effects)
- Step 5 (Studio) should be highlighted in gold as active
- Step 6 (Live) should be locked/faint
- Screenshot

### Step 6: Try starting a session
- If there's a script available in the dropdown, select it
- If a script is selected, the "Start Studio Session" button should become enabled (gold background, dark text)
- Click "Start Studio Session"
- Observe what happens:
  - **If OBS is running**: Should show "Connecting..." then "Building scene..." then "Ready" status
  - **If OBS is NOT running**: Should show an error state with a message like "Could not connect to OBS" — confirm the error message is clear and helpful (not a raw stack trace)
- Screenshot the result

### Step 7: Ready/Live state (only if OBS was running and session started)
- If the session reached "Ready" state:
  - Confirm there is a 9:16 aspect-ratio preview viewport (tall, narrow rectangle)
  - Confirm the preview shows OBS output (should NOT be completely black or show "Preview offline" if scene was built)
  - Confirm there is a section selector dropdown
  - Confirm there is a "Go Live" button (should be coral/red — this is the only place red appears)
  - Confirm there is an "End Session" button (ghost style)
  - Confirm a status chip shows "Ready" (should be sage green)
  - Screenshot

### Step 8: Go Live (only if in Ready state)
- Click "Go Live"
- Confirm the status changes to "LIVE" (coral/red chip)
- Confirm the preview viewport border changes to red/coral
- Confirm the "Go Live" button is replaced by a "Stop Live" button
- Screenshot

### Step 9: Stop Live
- Click "Stop Live"
- Confirm status goes back to "Ready" (green chip)
- Confirm "Stop Live" button is replaced by "Go Live" again
- Screenshot

### Step 10: End Session
- Click "End Session"
- Confirm the app returns to the idle state (script selector + "Start Studio Session" button)
- Confirm OBS disconnected cleanly (no error, no frozen state)
- Screenshot

### Step 11: Back navigation
- Click the "← Back" button
- Confirm it returns to the Home screen
- Confirm the pipeline stepper resets to show "Product" as active
- Screenshot

### Step 12: Settings access from Studio
- Navigate back to Studio
- Confirm there is a "Settings" button visible on the Studio screen (in the top-right chrome area)
- Click it
- Confirm it navigates to the Settings screen
- Screenshot

## Error state checks

### If OBS is NOT running:
- Start a session and confirm the error state shows
- Verify the error message is plain-language (e.g. "Could not connect to OBS. Is OBS open with WebSocket enabled, on the right port?")
- Verify the UI doesn't freeze — you should still be able to click "← Back" or change the script selection
- Verify there is no JavaScript error in the renderer (check DevTools console if accessible)

### If no scripts have avatar videos:
- The dropdown should show "No script selected" with no options
- A helper message should appear below the dropdown
- "Start Studio Session" should be disabled

## Design check

Verify these design tokens are correct (the app uses a champagne-gold on dark theme):
- Background is near-black (#08090A or very dark)
- Text is warm off-white, NOT pure white
- Gold accent (#C9A86A) appears on: active pipeline step, primary buttons ("Start Studio Session")
- Red/coral (#E0654E) appears ONLY on: "Go Live" button and LIVE status chip
- Green (#7FB890) appears on: "Ready" status chip
- All borders are thin and subtle (dark gray, not white)
- Font is Inter for UI text, JetBrains Mono for any technical/monospace values
- The preview viewport has rounded corners and a thin border

## Report format

Report in this format:

```
PHASE 1.6 VISUAL QA REPORT
==========================

OBS STATUS: running / not running

STEP RESULTS:
  1. Home Studio button:     PASS / FAIL — notes
  2. Studio navigation:      PASS / FAIL — notes
  3. Studio idle state:      PASS / FAIL — notes
  4. OBS running check:      running / not running
  5. Pipeline stepper:       PASS / FAIL — notes
  6. Start session:          PASS / FAIL / SKIPPED — notes
  7. Ready state:            PASS / FAIL / SKIPPED — notes
  8. Go Live:                PASS / FAIL / SKIPPED — notes
  9. Stop Live:              PASS / FAIL / SKIPPED — notes
 10. End Session:            PASS / FAIL / SKIPPED — notes
 11. Back navigation:        PASS / FAIL — notes
 12. Settings access:        PASS / FAIL — notes

DESIGN CHECK:
  - Background:      correct / wrong (describe)
  - Text color:      correct / wrong (describe)
  - Gold accent:     correct / wrong (describe)
  - Red/coral usage: correct / wrong (describe)
  - Green status:    correct / wrong (describe)
  - Borders:         correct / wrong (describe)
  - Typography:      correct / wrong (describe)
  - Preview viewport: correct / wrong (describe)

ISSUES FOUND:
  1. (describe)
  2. (describe)
  ...

OVERALL: PASS / PASS WITH NOTES / FAIL
```
