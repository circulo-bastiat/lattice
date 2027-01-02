# #13602 — ocean structures against the real 1.18.2 server (seed 1337)

Golden: `tools/golden/structgolden-ocean-1.18.2.json`, written by `node tools/structgolden-pregen.mjs` (real server, candidate chunks force-loaded, `structures.starts` read from the region files). Check: `structgolden-ocean`.

Fixed: the four sets' member pick uses `ChunkRandom.setCarverSeed` (ChunkGenerator.setStructureStarts); their piece random is the carver-seeded start random (ConfiguredStructureFeature.tryPlaceStart); buried treasure's gate is `setRegionSeed(.., 10387320).nextFloat() < 0.01`; shipwrecks have no height veto (biome only), use the jar's BEACHED/REGULAR template lists, rotation then template draw, anchored at chunk x*16 / z*16 about pivot (4,0,15); the monument stands at chunk x*16-29 from y 39.

Rulings (deviations kept): (1) shipwreck Y — vanilla moves the piece at generate time from the heightmaps and a chunk-random nextInt(3); the engine uses the surface height. (2) monument top y1 is 67, vanilla's box tops at 61 (engine's turret/lantern superset). (3) ocean ruins (#13888): OceanRuinGenerator's draw order is ported (rotation, large flag, template, cold = brick+cracked+mossy at one pos, cluster rooms; no height veto, as vanilla); piece counts and every piece's x/z box and height equal the real server's for all 8 golden starts. Only Y is declared (as (1)).
