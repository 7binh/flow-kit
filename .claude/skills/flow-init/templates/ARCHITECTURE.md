<!-- flow:unfilled (delete this line once the file is filled in) -->
<!-- Loaded into every session. Keep it under 6500 characters: patterns, not file lists. -->
# Architecture

One sentence: what this app does and for whom.

## Locked
<!-- Editing a path listed here needs the user's agreement. Start each bullet with the backticked globs, from the project root, then say why. -->
- `path/to/schema` why it is locked

## Stack
- Frontend:
- Backend:
- Database:
- Run: `command` · Test: `command` · Build: `command`

## Map
<!-- Where things live, and where a NEW thing of that kind goes. -->
| Kind | Path | Copy this example |
|------|------|-------------------|
| Page | | |
| API endpoint | | |
| Business logic | | |
| Data access | | |
| Test | | |

## Rules
<!-- Who may call whom, and what must never happen. Only rules the code really follows. -->
- UI → API → logic → data access. Never skip a layer.

## Decisions
<!-- Newest first, one line each: date, choice, reason. Only what git, a document or the user says; never guess a date or a reason. If the project already has a decision log, link it here instead of copying it. -->
