# #13402 — baked models proven against the jar

`tools/bakedmodel13402check.mjs` compares every block state, block-model item and generated sprite item with an independent
bake from the jar (a port of JsonUnbakedModel, BakedQuadFactory, CubeFace, ModelRotation, MultipartBakedModel,
WeightedBakedModel, ItemModelGenerator; it does not use bakelib). Found and fixed, both in `tools/bakelib.mjs`:

- `uvlock` turned the corner order inside the face's rect; vanilla turns the UVs about the texture centre (18,717 state hits in 102 blocks).
- Sprite items' east/west side strips were labelled with the declared face; vanilla takes the face from the corners, which is the opposite one.

Accepted differences: a 45° face may carry either of its two tied directions (vanilla picks by float rounding); the four
corners are stored in the reverse winding (mesher convention); positions are stored to 1/16 of a model unit; the atlas
UV inset (`getAnimationFrameDelta`) is not baked; sprite art is the 1.13.2 jar's where it has the file (D-5).
`item_frame` / `glow_item_frame` blockstates are entity models, not blocks, and are skipped.
