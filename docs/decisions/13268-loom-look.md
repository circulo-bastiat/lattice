# #13268 loom screen drawn from loom.png
Sheet `gui/container/loom.png` comes from the 1.18.2 jar (`jarNew`), the same source as grindstone/stonecutter (loom is 1.14+).
Coordinates are from `LoomScreen.drawBackground`. Banner previews are the 20x40 front face of `banner_base.png` with pattern layers
composited (`BE.composite`), drawn flat: 5x10 GUI px on buttons (x+4, y+2), 20x40 at (141, 8) for the output; the 3-D flag
renderer is not used (a flat orthographic view of the same texels). Buttons need a dye in the slot (`canApplyDyePattern`).
