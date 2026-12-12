# 13267 beacon screen look

`H.drawBeacon` blits `gui/container/beacon.png` (added to `tools/build-gui.mjs`; the 1.13.2 jar has it, same sheet list as enchanting_table) at BeaconScreen offsets: background (0,0) 230x219, button states u 0/22/44/66 v 219, done (90,220), cancel (112,220), effect sprites from the `mob_effects` sheet at +2,+2, payment icons at y+109 (x 20/41/63/86/108), titles centred at 62/169 colour 0xE0E0E0. Proof: `tools/beaconlookcheck.mjs`.
