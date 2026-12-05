# AUDIT-F4 — fuzzing the loaders (#12882, part of #11464)

Check: `node tools/fuzzloaders.mjs [--seed N] [--cmds N] [--nbt N]` (stage `fuzzloaders`). Seeded LCG; every failure line ends `[seed N]`.
Seeds run clean: 12882 (default), 1, 777 — ~64,000 assertions each.

| Area | What is fuzzed | Oracle |
|---|---|---|
| Commands | 4000 random/mutated lines (truncate, drop char, splice unicode, double space) built from every root + a 100-word hostile vocabulary, run at level 4 against a stub world | no throw, no >2 s hang, `{ok:boolean, lines:string[]}`, failure carries an error, no `undefined`/`[object`/`function(`/`TypeError` in feedback. Host-side roots (stop, ban, op, whitelist…) skipped. |
| NBT binary | 1500 random trees: write→read equal, re-encode byte-identical; 12 truncations each; 3 bit flips each | truncation must throw a clean `Error` (not RangeError/TypeError); corruption must not hang or throw non-Error |
| SNBT | round trip `toSnbt→parse→toSnbt`; ~950 malformed strings incl. 600-deep nesting | clean `Error` with a message, no hang |
| Recipes | all 1058: result item exists and count 1–64, every ingredient index in range and matching ≥1 item, every shaped/shapeless recipe craftable from its own ingredients; 4000 random grids; every item through smelting/stonecutting/smithing/fuel | no throw, valid stack, `fuelTime` a non-negative integer |
| Loot | all 943 tables × 9 contexts (looting, luck, silk touch, fishing, explosion, weather, enchant…) × 2 seeds | no throw/hang, every stack a real item with count ≥ 1, same seed reproduces |
| Shapes | 6000 random states through `Physics.shapesForState` | boxes finite, ordered, bounded. Equality with the jar is `shapecheck.mjs` (bytecode-run `blockshapes-1.18.2.tsv`), not repeated here. |

## Found and fixed
- **NBT reader truncation threw `RangeError`** (`src/02n_nbt.js`, `In.utf`): `getUint16` ran before the bounds check, so any input cut inside a string-length field raised `RangeError: Offset is outside the bounds of the DataView` instead of the `Error('EOF')` every other read raises. Callers that catch/format `Error` messages would see a raw engine error. Class audit: the other readers (`byte/short/int/long`, float/double) call `need()` first; `utf` was the only one that did not. Fixed by `need(2)` first.

## Not bugs (harness notes)
- Echoing user input such as `NaN` in an error (`/kill NaN` → `kill NaN <--[HERE]`) is vanilla behaviour, so `NaN` is not in the leak regex.
- Shape boxes may extend outside the unit cell (fence-gate/lightning-rod style); the range bound is [-1, 2].
- The command fuzz needs `07ox_enchhelper.js` and `07q_effects.js` loaded, as in the game; without them `/enchant` and `/effect` throw on `undefined.ids`, a harness gap not an engine bug.
