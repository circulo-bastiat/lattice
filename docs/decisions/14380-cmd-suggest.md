# #14380 command completion follows CommandSource

- Id arguments suggest `Identifier.toString()` and match by `CommandSource.forEachMatching` (`B.idMatch`), so
  `min` matches every `minecraft:` id (the namespace). The old matrix row expecting only `minecraft:minecart` was wrong.
- Inside `[`, a block suggestion replaces the whole word (vanilla replaces from the cursor; the text typed is the same).
