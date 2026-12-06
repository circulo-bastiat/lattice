# 13266 — furnace / blast furnace / smoker recipe books

Ports `AbstractFurnaceRecipeBookScreen` (+ `FurnaceRecipeBookScreen`, `BlastFurnaceRecipeBookScreen`, `SmokerRecipeBookScreen`)
as `RB.COOKING` / `RB.ctl(kind)` in `src/15n_recipebook.js` and the `drawFurnace` / `furnaceClick` wiring in `src/15_hud.js`.
The existing furnace menu (`Menu.furnaceMenu`) stands in for `AbstractFurnaceScreenHandler` / `FurnaceScreenHandler` /
`BlastFurnaceScreenHandler` / `SmokerScreenHandler` (slots 0 input, 1 fuel, 2 result; 1x1 craft grid = slot 0).

- Same `recipe_book.png` / `recipe_button.png` sheets as #13264. Filter button UV is (152,182) on these screens (`setBookButtonTexture`).
- Book button (x+20, h/2-49) 20x18 (`AbstractFurnaceScreen.init`). Tabs: `RecipeBookGroup.FURNACE/BLAST_FURNACE/SMOKER`.
- Ghost: output over slot 2, `getAllowedFuels` (every `Recipes.fuelTime > 0` item) over an empty fuel slot, ingredient over slot 0.
- Tooltip text: "Showing Smeltable" / "Showing All" (`gui.recipebook.toggleRecipes.*`).
- Tab icon item names for blast furnace (redstone_ore; iron_shovel + golden_leggings) are from memory of 1.18 (the .decomp holds obfuscated field ids): verify against the referee when convenient.
