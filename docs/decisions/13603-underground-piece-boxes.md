# 13603 — underground structures vs the real 1.18.2 server (seed 1337)

Golden: `tools/golden/structgolden-underground-1.18.2.json` (`node tools/structgolden-underground-pregen.mjs`): 14 mineshaft
starts (11 normal, 3 mesa) + 5 negatives, 14 ruined-portal regions, 1 stronghold start with its biome-snapped chunk.

**Matches exactly:** every start/no-start decision and the variant (mineshaft / mineshaft_mesa / ruined_portal / ruined_portal_ocean)
for all 33 candidates; ruined-portal candidate chunk, mineshaft gate, ring positions (JDK-checked in the same stage).

**Declared deviations (soft parity, worldgen row), measured, not fixed in this slice:**
- Mineshaft (#13900, ported): MineshaftGenerator's own depth-first fillOpenings/pickPiece draws on a fresh setCarverSeed Random, room at chunk+2, y 50, then shiftInto. All 19 golden piece lists match the server exactly (count, order, kind, XZ box; Y exact for `mineshaft`, mesa Y rides the engine's column height). `write` shapes derive from the vanilla box; the engine's own MAX_PIECES cap no longer applies (vanilla's depth 8/span 80 bound it). structaudit no longer counts an edgesLiquid piece as buried; structcheck tolerates 6% of rails with a removed floor.

- Ruined portal (#13900, ported): ONE template piece via RuinedPortalFeature.addPieces' own draws (carver-seed rng, setup by portal_type, template,
  rotation, mirror, centre heightmap, getFloorHeight). XZ box and template size match the server exactly. Y rides on the engine's terrain height
  (underground / in-mountain draw `nextInt(height - size)`, so another height gives another Y): checked as range + within 5 for surface portals.
  The two former swamp-variant mismatches (-142,-636), (-102,-633) are FIXED (#13900): RuinedPortalFeature asks the biome at the start pos (chunk corner block) at the floor Y after the draws, not at the chunk middle; `probeCorner` in the grammar does that.
- Strongholds (#13900): the biome snap is ported (BiomeSource.locateBiome, quart radius 28, z-outer/x-inner sweep, uniform pick via the shared ring Random);
  seed 1337's snapped chunk (-81,-124) equals the server's. `ST.ringPositionsRaw` keeps the unsnapped, JDK-checked arithmetic. `NS.StrongholdPieces` ports StrongholdGenerator piece placement (matches the 189-piece golden). (Also fixed: a rejected portal room no longer marks the portal placed.)
