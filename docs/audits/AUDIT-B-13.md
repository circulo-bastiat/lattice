# AUDIT-B-13 — src/14m_sleep.js .. 15g_commands.js (13 files) — #12869

Method: script (every `X.name = function|(|=>` export, whole-word count over src/ + tools/; 1 = definition only); grep TODO/FIXME/HACK/OWED.

## TODO/FIXME/HACK
None in the 13 files.

## Dead code — DELETED (count 1 across src/ and tools/)
- `T.keyToText` (14o), `H.iconCacheStats` (15_hud), `O.focusCount` (15f).

## Dead-looking, KEPT
- `H.resetCrackTiles` (15_hud): no caller; it is the atlas-rebuild hook (atlas is built once at startup today). Kept, not proven stale.

## OWED rows
- `Sleep.OWED`: one live row (multiplayer vote UI, moot); rest are struck-history comments. Kept (sleepcheck/usecheck guard).
- `C.OWED` (15e): the 60 builtin/entity items row. Text says block-entity renderer "G17e" is unbuilt, but 14m's note says BE render is built (ER.BE_WORLD_OWED empty): row is possibly stale; guarded by creativecheck, not changed here.
- `O.OWED` (15f): out-of-scope screens, live and used for disabled buttons. `Commands.EXECUTE_OWED = []` and `OWED_NOTE` are guarded by commandcheck.

left: file-by-file read against .decomp of the 15k lines; C.OWED staleness vs item-icon rendering of chests/beds; resetCrackTiles wiring.
