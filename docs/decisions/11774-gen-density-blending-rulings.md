# #11774 world/gen: density function, blending and sampler classes (ruling)

Worldgen is the "cheap" area (CLAUDE.md governing principle); a deviation here is a ruling. See also 11494-worldgen-class-triage.md.

Not ported as classes, replaced by the hand-built column stack (Deviation #1, `src/04d_column.js`, caves `src/04b_caves.js`):
- net/minecraft/world/gen/densityfunction/DensityFunction: vanilla's density-function graph is not evaluated. `04d_column.js` fits the
  same silhouette with a cheap height/spline model (it cites `DensityFunctions.method_41209` and `depth.json` where it matches).
- net/minecraft/world/gen/chunk/NoiseSamplingConfig, net/minecraft/world/gen/chunk/SlideConfig: noise-router inputs; slide is hand-fit (D-231).
- net/minecraft/world/gen/chunk/VerticalBlockSample, net/minecraft/world/gen/HeightContext: Java plumbing for those samplers and for height providers; heights are plain numbers here.
- net/minecraft/world/gen/chunk/Blender, net/minecraft/world/gen/chunk/BlendingData: only for upgrading pre-1.18 chunks; MC-Lite has none (blending is identity in a fresh world, `04d_column.js`).
- net/minecraft/world/gen/OreVeinSampler, BlockSource, ChainedBlockSource, StructureWeightSampler, StructureWeightType: part of the density/aquifer stack; the beard is replaced by `04u_struct_surface.js`.

Revisit if exact vanilla terrain (a referee-level density port) is ever wanted.
