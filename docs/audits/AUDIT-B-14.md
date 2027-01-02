# AUDIT-B-14 — src/15g_gamerules.js .. 18_bench.js (25 files) — #12870

Method: script (every `X.name = function|(` export, whole-word count over src/ + tools/; 1 = definition only); grep TODO/FIXME/HACK/OWED.

## TODO/FIXME/HACK
None in the 25 files.

## Dead-looking exports, KEPT (vanilla API parity, tiny, no caller)
- `CP.setTickConsumer`, `CP.getQueueAsStream` (16bt_ticks, ProtoChunkTicks/LevelChunkTicks API), `getAllocatedBits`, `cacheSize` (16bs_region, RegionFile API). Not deleted: no harm, parity surface. (`onload`/`oncomplete`/`onupgradeneeded` are DOM handlers, live.)

## OWED rows
- `BE.OWED` (15h): empty array, guarded by bemodelcheck / bemodel11644check / g11bcheck (they break if it is non-empty or a blank item is unlisted). Keep.
- `15i_diag` "OWED, NAMED": two deliberate non-ports (3D overlay tint, trace export), legitimately documented, not bugs.
- `15mc_createworld` header OWED (buffet customize search box, Import Settings, Bonus Chest block): real remaining features; filed as #13009.
- 16b_save / 17_main comments citing `Diff.OWED`, `Mnt.OWED`, `Px.OWED`, `Rd.OWED` are history references to closed rows, not rows themselves.

left: no wiring/vanilla-behaviour comparison was done per file beyond the above scan; no issues filed for 15mc owed items.

## #13659 — .decomp comparison of 16b_save (chunkTicksNbt), 16bs_region, 16bt_ticks
- 16bt_ticks vs world/tick (OrderedTick, Tick, ChunkTickScheduler, SimpleTickScheduler, MultiTickScheduler, TickPriority.byIndex): match. Benign: toNbt lists the queue in insertion order, vanilla in PriorityQueue heap order (same set; order not observable).
- 16bs_region vs RegionFile/SectorMap/ChunkBuffer/RegionBasedStorage: match (header validation, 5-byte chunk header, >=256-sector .mcc, free-after-write order, LRU 256).
- 16b_save: not a ChunkSerializer port (localStorage edit-diff save); full chunk NBT is 16bc_chunkser. Only chunkTicksNbt overlaps: BUG fixed — Behave.pendingTicks typed every tick `minecraft:block`; vanilla writes Registry.BLOCK.getId(block at pos). Check: chunkticks13659check.
- Not covered: fluid_ticks (Behave has one block-tick queue only).
## #13660 (B14-R3) — 16_settings.js options.txt, 16c_worlds.js vs .decomp GameOptions / LevelSummary
- `optionsTxt` key set, order, defaults: MATCH (optionstxtcheck, #13608).
- BUG fixed: GameOptions.write's first line `version:<worldVersion>` (2975) was missing. Check: optionsparsecheck.
- BUG fixed: GameOptions.load visitors: booleans are `"true".equals` (else false), doubles/floats accept true/false as 1/0, ints need Integer.parseInt, bad values keep the old one. parseOptionsTxt was lenient. Check: optionsparsecheck (4 breaks caught).
- BENIGN/ruled: render/simulation distance clamp is 2..32 (vanilla 2..16/5..16; MC-Lite range ruling); key_* only written for non-default binds; fullscreenResolution not written.
- 16c_worlds: IndexedDB store, no vanilla analogue except LevelSummary.compareTo — BUG fixed: lastPlayed ties now break by name.
## #13658 — 15g_gamerules.js, 15g_keybinds.js vs .decomp (1.18.2)
- GameRules: all 35 `register(...)` names, Category enum (order player..misc) and Boolean/Int defaults compared mechanically against GameRules.java and NS.DATA.gameRules: match (no extra/missing rules). Sort-by-name within category matches. Lang labels typed from memory are render-only, owed with the lang extract (already noted in the file header).
- KeyBinds: every default key code (GLFW 87/65/83/68/32/340/341/69/70/81/84/258/47/80/291/294/300/76/67/88, mouse 0/1/2, hotbar 49..57, unknown for smoothCamera/spectatorOutlines), every category, CATEGORY_ORDER_MAP, sort (category then translated name), conflict rule (unbound never conflicts, equals = same bound key), Esc -> unbound: match. allKeys order differs in the array (benign: sort order is total on category+name).
- Result: no bugs.
