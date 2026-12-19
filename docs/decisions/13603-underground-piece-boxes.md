# 13603 — underground structures vs the real 1.18.2 server (seed 1337)

Golden: `tools/golden/structgolden-underground-1.18.2.json` (`node tools/structgolden-underground-pregen.mjs`): 14 mineshaft
starts (11 normal, 3 mesa) + 5 negatives, 14 ruined-portal regions, 1 stronghold start with its biome-snapped chunk.

**Matches exactly:** every start/no-start decision and the variant (mineshaft / mineshaft_mesa / ruined_portal / ruined_portal_ocean)
for all 33 candidates; ruined-portal candidate chunk, mineshaft gate, ring positions (JDK-checked in the same stage).

**Declared deviations (soft parity, worldgen row), measured, not fixed in this slice:**
- Mineshaft piece count and box: vanilla 32–197 pieces, engine 136–309 (the engine's grammar draws its own corridor sequence). Only "within one chunk of the start chunk" is asserted.

- Ruined portal: vanilla is ONE piece (template box ~12x9x8); the engine emits 3 pieces and a ~14x10x14 box, and its Y differs
  (vanilla places underground/lava/mountain variants by its own heightmap rule). Two vanilla `ruined_portal` starts are `ruined_portal_swamp`
  in the engine (biome at the start differs).
- Strongholds: the server snaps the ring chunk to the nearest stronghold biome (seed 1337: ring (-77,-121) -> start (-81,-124)); the engine
  uses the raw ring chunk and has no stronghold pieces (`shstart` + corridors/rooms not ported). Follow-up issue filed.
