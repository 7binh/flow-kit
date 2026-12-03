<!-- flow:unfilled (delete this line once the file is filled in) -->
<!-- Loaded into every session. Keep it under 6500 characters: patterns, not file lists. -->
# Architecture

One sentence: what this app does and for whom.

## Locked
<!-- Editing a path listed here makes Claude ask first. One backticked glob per bullet. -->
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
<!-- Newest first, one line each: date, choice, reason. -->
