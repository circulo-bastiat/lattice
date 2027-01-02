# #14495: ruined portal pass and igloo, what deviates

- Igloo shaft offsets and draw order already matched IglooGenerator; added chest loot and the (3,0,5) snow block.
- Position hashes replace vanilla's single Random in the processors, netherrack base, vines and leaves.
- Netherrack heights come from Column.height (cheap worldgen); vanilla reads the WG heightmap.
- A vine whose neighbour lies in the next chunk is skipped; "full face" is read as an opaque block (vanilla: leaves and some stair/slab faces too).
- The netherrack pass is `piece.after` with a wider `wbox`, so the start keeps vanilla's single-piece box.
