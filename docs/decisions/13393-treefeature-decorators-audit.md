# #13393 — TreeFeature body + TreeDecorators vs .decomp (04k_feat_trees)

Per function: matches / deviation / bug (fixed, check `tools/treedecor13393check.mjs`).

| Unit | Verdict |
|---|---|
| TreeFeature.generate: height draws, `getTopPosition` / min-size clip, `y>=bottom+1 && y+h+1<=top` | matches (treefeature11605check) |
| canTreeReplace / validTreePos (air, leaves, replaceable plant, water) | deviation: any non-solid or leaf block is free (documented in file header) |
| `ignore_vines` | deviation: unused (vines are non-solid, already free) |
| placeLogsAndLeaves leaf distance 1..6 rings | matches (D-488) |
| BeehiveTreeDecorator | **bug, fixed**: nest row was lowest leaf y+1, vanilla `max(lowestLeaf-1, lowestLog+1)`; no-leaf branch `min(lowLog+1+nextInt(3), highLog)` was missing; nest faced a random side, vanilla always faces SOUTH and sits E/S/W of a log (never N); vanilla needs nest AND the block south of it to be exactly air (Feature.isAir), was "free" incl. leaves/plants. Deviation kept: bee-fill draws are hoisted before the gates; vanilla's shuffle uses an unseeded Random so side order is not reproducible anyway. |
| CocoaBeansTreeDecorator | **bug, fixed**: directions looped N,S,W,E; vanilla `Direction.Type.HORIZONTAL` is N,E,S,W. Deviation kept: age draw hoisted (vanilla draws it only when the spot is air). |
| TrunkVine / LeavesVine | **bug, fixed**: loop order was N,S,W,E; vanilla W,E,N,S (draw order decides which side gets vines). Vine trail length 4 and probabilities match. Deviation kept: source block must exist (#19). |
| AlterGroundTreeDecorator | matches (disc shape, 4 corners + 5 random ring draws); deviation: ground y from the heightmap instead of vanilla's y+2..y-3 column search. |
