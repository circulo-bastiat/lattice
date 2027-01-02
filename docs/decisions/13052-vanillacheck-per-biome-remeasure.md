# vanillacheck §11: a failing per-biome cell is re-measured before it counts (#13052)

Hosted run at c8a9bf2: `sparse_jungle/oak_leaves` 0.27x over 8 chunks (vanilla 139/ch). A local real server,
same seed, same 8 chunks: 40/ch, 0.92x. Over 43 chunks: 1.24x. The block floor counts blocks, but the draws
are trees in a few chunks. A cell outside the band is now read again over up to 60 chunks of its biome and
fails only if it is still outside. No band or fence moved; a break proves a repeated deficit still fails.

Seen, not changed: `--biome-chunks 60` reads several biomes' `chest` cells at 16x-52x.
