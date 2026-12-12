# 13343 / 13409: LITHIUM-4 (block-entity sleeping) and LITHIUM-5 (tick bookkeeping) are not built

Ruling (6 Dec 2026). The 6 Dec before/after showed no change for these two because the bench worlds
were light. The heavy re-measures were then done:

- LITHIUM-8 (#13380): 296 hoppers + 300 furnaces + a hopper ring cost 0.15 ms/tick, 0.3% of the 50 ms
  budget. Block-entity sleeping is not needed at scale.
- LITHIUM-9 (#13381): a village with 30 villagers: POI search is 0.4% of the tick. No POI index.

Both areas stay far under the 3% threshold set by the tracker, so by the tracker's own rule they are
closed as not-needed. Built and proven: LITHIUM-2 (collisions), LITHIUM-3 (pathing), LITHIUM-7
(entity spatial index, the 43% cost). Re-open only if lithiummeasure.mjs shows >3% on a heavier world.
Numbers: docs/audits/lithium-measure-2026-12-05.md, lithium9-village-2026-12-06.md.
