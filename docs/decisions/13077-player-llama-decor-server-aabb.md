# 13077 — real-server AABB for llama_decor, player, player_slim

- llama_decor is not an EntityType: it is the llama with a carpet (ALIAS llama_decor -> llama). Its box is the llama box, so the llama probe covers it (PROBE_VIA in tools/mobproofhitbox.mjs).
- player / player_slim cannot be spawned through rcon on the referee server (no fake player; same reason as docs/decisions/12380). Their box is checked against the decompiled PlayerEntity.POSE_DIMENSIONS and the jar table; the 'Probe walk' gap is ruled out in passOf (RULED_OUT).
