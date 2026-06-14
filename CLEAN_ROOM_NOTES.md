# Clean Room Notes

AV5LiveStudio is written entirely from scratch. Research studied a competitor app
for **ideas only** — architecture and patterns. We never copy that app's source
code, file names, API paths, UI text, or identifiers. This keeps AV5LiveStudio
provably our own work. See `Context/06_CLEAN_ROOM_RULES.md` for the full rule.

## Forbidden terms

The following terms must never appear anywhere in the codebase — not in code,
file names, comments, commit messages, or UI text (matched case-insensitively):

- bhb
- boltcut
- bocalive
- sjzn
- yzero
- bhbcode
- bhbapp
- ai-live-studio-i18n
- ailivestudioi18nlogin
- bhb-session-token
- bhb-client-info
- bhb-api-auth
- @bhb-frontend
- "ai_live" used as a path or URL prefix

## Enforcement

A git pre-commit hook (`.githooks/pre-commit`) scans staged changes for these
terms and **rejects the commit** if any are found, naming the offending file and
term. Enable it once per clone:

```sh
git config core.hooksPath .githooks
```

The scan deliberately skips three locations, because they list the terms on
purpose in order to ban them:

- `Context/` (the planning docs)
- `.githooks/` (the guard itself)
- `CLEAN_ROOM_NOTES.md` (this file)

Everything else is scanned. If you must reference a forbidden term in
documentation, add it to one of the skipped locations or the guard will reject
the commit.
