# 13281 — trading screen drawn from villager2.png

`H.drawTrading` now blits `villager2.png` (512x256, 276x166 panel) from the **1.18.2 jar** (same source as grindstone/stonecutter; the 1.13.2 jar only has the old `villager.png`, which stays as sheet `merchant`). New sheet `merchant2`.
Offsets from `MerchantScreen`: rows 89x20 at (5, 18+20r) with the widgets.png button, items at 10/40/73, arrow (15|25,171) 10x9 at x+60, discount strike (0,176) 9x2, cross (311,0) 28x21 at (182,35), xp bar (0,186)/(0,191) at (136,16), scroller (0|6,199) 6x27 at (94,18+thumb). Slots (136,37)/(162,37)/(220,37). All text through `NS.Gui.text`.
Not owed/not done: the player-inventory slots are not drawn on this screen (unchanged), the pending-xp preview segment (needs the offer's merchant xp).
