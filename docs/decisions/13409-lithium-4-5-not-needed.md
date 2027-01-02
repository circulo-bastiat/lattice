# 13409 — LITHIUM-4 (block-entity sleeping) and LITHIUM-5 (tick bookkeeping): not built, ruling

Date: 2026-12-06. Source: docs/audits/lithium-proof-2026-12-06.md.

Ruling: neither unit is built now. The proof shows "no change" because there is nothing to save in the bench worlds, not because an optimisation failed to land.

- Block entities: 0.024 ms/tick on flat200 (12 hoppers + furnaces), 0.002 terrain, 0.005 many. That is 0.2% of a 12 ms tick. A sleeping scheme would add a wake-up path to every neighbour/inventory change and so risks parity (hopper cooldowns, comparator updates), which Dan's brief rates ABSOLUTE for everything but worldgen/rendering.
- Tick bookkeeping (scheduled/fluid/POI/random): 0.594 -> 0.641 ms on flat200 is the pond's fluid ticks (0.58 ms, vanilla-exact flow). No POI load exists in any bench world (POI search 0.000).
- Revisit trigger: if lithiumbench on a heavy world (LITHIUM-8/9: hundreds of hoppers, a village's POIs) shows block entities or tick bookkeeping above 5% of the whole tick, reopen as a new issue with that world as evidence.
- Also noted: the 6 Dec audit's remark that tools/pilot.mjs is absent and scrubstablecheck is red (botidentitycheck literal) is infrastructure, not part of this ruling.
