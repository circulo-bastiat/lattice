# 13682 — sprint spend "gaps" vs the real server are the server's own tick, not engine bugs

Source: `ServerPlayNetworkHandler.onPlayerMove` (stats distance = packet pos − pos before the packet) and `PlayerEntity.increaseTravelMotionStats`.
The engine's rules match (sprint 0.1/m on ground, swim/submerged/touching-water 0.01/m, whole-cm rounding): the 4 exact scenarios agree to 2e-4.
The golden's sprintJump +0.002 at tick 20 and water 0.0008/tick are extra travel the real server charges from its OWN per-tick `travel()` on its stored
velocity between client packets (the bot cannot cancel it; 1.18.2 movement is client-authoritative, no player_input). The engine is the client
side, so it correctly does not charge it. Ruling: pinned as a bounded artifact (server−engine spend in [0, 0.004], nondecreasing, positions exact)
in `tools/sprintserverlockstepcheck.mjs`, which proves it breaks.
