# #11774 world/gen: feature, config, provider, trunk/foliage, random and structure classes (ruling)

Worldgen is the "cheap" area. These 154 Yarn classes are not ported one-to-one: the Java config/registry/list classes are folded into
the data-driven handlers (JSON configs compiled by `src/04j_features.js`, tree tables in `04k_feat_trees.js`, feature kinds in `04m/04n/04p/04q/04z`,
structures in `04w2_structure_classes.js`, Java RNGs in `03b_noise.js`). Density/blending classes are in 11774-gen-density-blending-rulings.md.
`tools/genmapfeat.json` is the table (class -> handler file + anchor); `tools/genmapfeat.mjs` checks every class is cited and every anchor is live.
