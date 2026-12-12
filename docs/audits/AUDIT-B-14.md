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
