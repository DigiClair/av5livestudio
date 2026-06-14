# OpenCode Build Prompt — Phase 1.2: Skincare Product Library

Record per the agent workflow. Result goes back to VDOAV5 for light QA.

============================================================
COPY EVERYTHING BETWEEN >>> START and >>> END INTO OPENCODE
============================================================

>>> START

Context: Phases 1.0, 1.1, 1.1A are DONE, committed, approved. The app launches to
a Home screen with the dark + champagne-gold look and a static pipeline stepper;
Settings stores four API keys (OpenAgentic, ElevenLabs, HeyGen, WaveSpeed) + OBS
password in the macOS Keychain, behind the typed window.av5 bridge; OBS + 
WaveSpeed connection tests work. Latest commit: ee05c71. Working tree clean.

This is Phase 1.2: the SKINCARE PRODUCT LIBRARY — the first real feature and the
foundation of the whole app (the script is generated FROM product knowledge, so
products come first). No script/voice/avatar yet.

WORKING DIRECTORY:
  /Users/videoavenys/VDOAV5/Vibecode/AV5LiveStudio/

READ FIRST (source of truth):
  AGENTS.md
  Context/01_APP_ARCHITECTURE.md   (§5 data model — the Product object + storage)
  Context/02_UI_CONTEXT.md         (§2B Product Library screen + status language)
  Context/04_FRAMEWORK_SYSTEM.md   (storage, IPC, conventions, definition of done)
  Context/05_PRODUCT_WORKFLOW.md   (§1 STEP 2 + §3 skincare claim safety)
  Context/06_CLEAN_ROOM_RULES.md
  Context/09_DESIGN_SYSTEM.md      (build the UI to these tokens)

REMINDERS (AGENTS.md hard rules):
  - Security: contextIsolation true / nodeIntegration false / sandbox true.
    Renderer never touches fs directly — all reads/writes go through window.av5
    to the main process. Validate all renderer input in main (untrusted).
  - Clean room: forbidden words enforced by the guard. Write our own naming.
  - If the guard blocks a commit, STOP and report — never delete to pass.
  - Say "I decided X because Y"; don't claim Aliff approved anything.
  - One phase only. Stop after Phase 1.2 is verified. No script/voice/avatar.

GOAL OF THIS PHASE:
  Aliff can add, view, edit, and delete Avenys SKINCARE products, each captured as
  STRUCTURED knowledge (not one big text box), saved as local JSON. Claim-safety
  fields are present and visually distinct. This is the data the script generator
  will consume in Phase 1.3.

DATA MODEL — PRODUCT (skincare-first; from Context/01 §5):
  Define a typed Product in types/. Fields:
    Core:  id, brand, name, category ('skincare' for now), price, promo_price,
           stock_status, short_name (optional)
    Selling: selling_points[] (list of short strings), proof_points[] (optional)
    Skincare-specific: skin_type, ingredient_highlights[], texture, how_to_use,
           who_should_use, who_should_avoid, routine_step
    CLAIM SAFETY (brand/legal critical — make these visually distinct in the UI):
           claim_allowed[]  (claims the script MAY make),
           claim_blocked[]  (claims the script must NEVER make),
           disclaimer       (text shown where appropriate)
    Media:  images[] (store file paths/URLs the user provides; no upload pipeline
            this phase — a simple list of paths/URLs is fine), videos[] (optional)
    Meta:   schemaVersion, createdAt, updatedAt
  Make most fields optional except id, name, category, brand — Aliff should be
  able to save a product with partial info and fill in more later.

BUILD THESE:

1. PRODUCT STORAGE (main process)
   - main/storage/products.ts (reuse the atomic-write pattern from the existing
     settings storage: temp file -> rename; add a .backup before overwrite for
     product files).
   - One JSON file per product at userData/products/<id>.json
     (~/Library/Application Support/AV5LiveStudio/products/).
   - Functions: listProducts(), getProduct(id), saveProduct(product) (create or
     update; set timestamps + schemaVersion), deleteProduct(id).
   - Validate shape in main; generate id (e.g. a short uuid) on create.

2. IPC BRIDGE (preload + main)
   - Grow window.av5 with a typed products surface:
       av5.products.list()          -> Promise<ProductSummary[]>
       av5.products.get(id)         -> Promise<Product | null>
       av5.products.save(product)   -> Promise<Product>
       av5.products.delete(id)      -> Promise<void>
   - Named invoke/handle channels; validate input in main; document in ipc/README.

3. PRODUCT LIBRARY SCREEN (renderer/screens/ProductLibrary.tsx)
   - Reachable from Home (extend the existing simple nav; the pipeline stepper
     stays — "Product" is its first stage, so this screen IS the Product stage).
   - A list/grid of saved products as cards (name, brand, price, a small "claim-
     safe" indicator if claim_allowed/blocked are set). Empty state when none.
   - "Add Product" opens an editor (modal or panel) with the structured fields
     grouped into clear sections: Basics / Selling / Skincare details /
     CLAIM SAFETY (visually distinct — e.g. its own bordered section with a clear
     heading) / Media.
   - selling_points, ingredient_highlights, claim_allowed, claim_blocked are
     LIST inputs (add/remove individual items), not a single textarea.
   - Edit and Delete per product. Delete asks for confirmation (danger styling).
   - Use the design tokens; one gold primary button per view max; friendly
     validation (e.g. name required), no raw errors.

4. SHARED TYPES (types/)
   - Export Product, ProductSummary, and any sub-types so both main and renderer
     use the same shapes.

DO NOT (out of scope):
  - No script generation, no AI calls, no voice/avatar.
  - No image UPLOAD pipeline — just let the user paste/enter image paths or URLs
    into a list for now (real uploads come later if needed).
  - Don't touch the keys/OBS/WaveSpeed code beyond what's needed to add the nav.

VERIFY BEFORE REPORTING (actually run these):
  1. `npm run build` passes (typecheck clean, all layers bundle).
  2. `npm run dev` launches; Product Library opens from Home; matches the
     dark/gold design; claim-safety section is visually distinct; no devtools
     console errors.
  3. Create a product with structured fields (incl. a couple selling points, an
     allowed claim, a blocked claim) -> it saves to userData/products/<id>.json;
     re-open the app -> it's still there; edit -> changes persist; delete (with
     confirm) -> file removed.
  4. List inputs work (can add and remove individual selling points / claims).
  5. Clean-room guard passes; nothing secret staged; product JSON lives in
     userData, NOT in the repo (confirm products/ isn't tracked — it's user data).

REPORT BACK with:
  - Files added/changed (tree)
  - The Product type you settled on (field list) and the av5.products.* surface
  - Each verification step result (verified vs untested), clearly separated
  - Any decision ("I decided X because Y") or blocker
  - Confirm NOT committed; stage + build + verify, then STOP for approval.

Do not start Phase 1.3. Stop after Phase 1.2 is verified.

>>> END

============================================================
AFTER OPENCODE FINISHES
============================================================
Aliff: paste OpenCode's full reply back to VDOAV5 for light QA. Then test it
yourself in `npm run dev` (add a real Avenys skincare product), then approve and
we commit before Phase 1.3 (script generation).
