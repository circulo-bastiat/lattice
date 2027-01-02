# 12380 — swim / crouch pose boxes: player-only, not provable by rcon

Decompiled 1.18.2: the only per-pose dimension map keyed on SWIMMING/CROUCHING is `PlayerEntity.POSE_DIMENSIONS` (PlayerEntity.java:125, used at :1969).
Every other mob's `getDimensions(pose)` returns its EntityType box in swim/crouch, which is what the golden extras table and `mobproofhitbox` already check
(swim/crouch == standing for non-players, 0.6x0.6 / 0.6x1.5 for the player). Mobs with real pose boxes (villager SLEEP, goat LONG_JUMP) are proven on the real server.
A player pose cannot be produced through rcon on the referee server (no fake player), so the swim/crouch player boxes stay checked against the decompiled table only.
