# 13269 cartography table screen look

`H.drawCartography` blits `gui/container/cartography_table.png` (1.14+, so taken from the 1.18.2 jar in `tools/build-gui.mjs`, same source as stonecutter/grindstone) at CartographyTableScreen offsets: background (0,0) 176x166; paper zoom preview (226,66) 66x66 at 67,13; clone pages (226,132) 50x66 at 83,13 and 67,29; glass-pane lock preview (226,0) plus overlay (0,166) at 66,12; error cross (226,132) 28x21 at 35,31 for locked/max-zoom maps. Map pixel contents inside the preview are not drawn (owed). Proof: `tools/cartographylookcheck.mjs`.
