# Mods research (#11467), 5 Dec 2026

Done by the commander in an interactive session with web search (workers have none). Dan lifted the #10620 hold the same day in chat: "Lift the hold fully". Behaviour described in our own words; no mod code was read or copied. Sources at the end (all read 5 Dec 2026).

## Ground rules that follow from the research
- **Lithium and C2ME change speed, never behaviour.** Both projects say so about themselves. In MC-Lite that means every unit keeps the whole lockstep/referee suite green with no golden changes, and shows its gain on bench-data. Lithium's `minimal_nonvanilla` group (small deliberate deviations) is out of scope.
- **Jade and AppleSkin are HUD additions.** They are switchable and **default OFF**, so the vanilla look stays the default (the parity rule). They draw in the vanilla style (GUI sheets + bitmap font, the GUI-LOOK rules).
- **Licences:** Lithium LGPL-3.0, C2ME MIT, Jade CC BY-NC-SA 4.0, AppleSkin Unlicense. We re-implement behaviour from vanilla `.decomp` and our engine and copy nothing.

## Lithium (CaffeineMC) - tracker #13343
- **What:** a game-logic optimisation mod for client and server, Fabric/NeoForge. 1.18.2 builds: 0.7.10, then a 0.10.2 backport. Each optimisation can be switched off on its own through its mixin config.
- **Groups:** ai (pathing, POI, sensors), alloc, block (fluids, redstone wire, hoppers), chunk (block access, palettes, serialisation), collections, entity (collisions, lookups), gen, math, shapes (VoxelShape), util (block tracking), world (block-entity ticking and sleeping, tick scheduler, explosions, raycasts); plus `minimal_nonvanilla` (out of scope) and `experimental` (off by default).
- **MC-Lite today:** nothing named Lithium in `src/`. The port follows vanilla structure, so most of these hot paths exist in vanilla form.
- **Units:** LITHIUM-1 #13344 measures the tick per subsystem first. LITHIUM-2 collisions #13345, LITHIUM-3 pathfinding #13346, LITHIUM-4 block-entity/hopper sleeping #13347, LITHIUM-5 scheduler/POI/entity lookups #13348 each depend on it and are closed as not-needed under 3% of the tick.
- **Proof:** lockstep/referee lanes unchanged, plus an old-vs-new equivalence check per unit, plus bench-data before/after.

## C2ME (RelativityMC / ishland) - umbrella #1907
- **What:** parallel chunk generation, IO and loading; MIT; 1.18.2 build 0.2.0+alpha.7. It keeps vanilla behaviour by default, and notes that vanilla worldgen itself varies run to run under threading. Modules: chunk IO opts, rewritten chunk serializer, worldgen general/vanilla opts, biome cache, density function compiler, scheduling, threaded lighting, a rewritten chunk system, no-tick view distance, math/alloc opts.
- **MC-Lite today:** C2ME-1..8 (#1899-#1906: measure, determinism gate, scheduler, ChunkStatus pipeline, density compiler, worldgen micro-opts, storage off-thread, lighting off-thread) are all closed; the worker pool is `src/09_jobs.js`, stages in `src/04_worldgen.js`. MC-Lite's determinism gate is STRICTER than C2ME's (threaded world must be byte-identical).
- **Unit:** C2ME-9 #13349 maps each C2ME module onto the landed unit + check (or "meaningless in a browser", or a new gap unit) and closes #1907.

## Jade (Snownee) - tracker #13350
- **What:** the "what am I looking at" overlay (Hwyla/Waila successor), CC BY-NC-SA 4.0, 1.18.x builds exist. Client-only works, but some data (container contents, brewing fuel, bees) needs the server side. Shows: name and source, harvest tool/tier, mob health/armor, growth stages, machine progress, effects, horse stats, item frames, jukebox, beehive. Keypad keys open settings, toggle the overlay, toggle liquids and narrate.
- **MC-Lite today:** nothing. All the data exists in engine state (one process, so no server sync is needed).
- **Units:** JADE-1 providers #13351 (pure data, checks against engine fields); JADE-2 overlay + option (default OFF) + unbound keys #13352.

## AppleSkin (squeek502) - tracker #13353
- **What:** food HUD information only, no mechanics changed; Unlicense; 1.18.2 build 2.5.1 (Fabric + Forge). Food values in tooltips; saturation and exhaustion on the HUD; a held-food preview of hunger/saturation and of health regen; hunger/saturation/exhaustion in F3; on servers it syncs saturation/exhaustion to the client.
- **MC-Lite today:** nothing. The numbers live in `src/14d_survival.js` and are proven by lockstep-hunger.
- **Units:** APPLESKIN-1 tooltips + F3 #13354; APPLESKIN-2 HUD overlays + previews #13355 (both switchable, default OFF).

## Other mods worth the same treatment later (one line each, NOT filed)
- **Sodium / Starlight-style lighting:** rendering and light-engine speed; C2ME-8 and the renderer already cover most of it.
- **FerriteCore:** memory use of block-state tables. Only worth it if `low.worldMB`/`arenaMB` on bench-data become a problem.
- **Mod Menu-style options list / Xaero-style minimap:** UI additions that would need Dan's say on scope.

## Units filed (count per mod)
Lithium 5 + tracker, C2ME 1 (umbrella exists), Jade 2 + tracker, AppleSkin 2 + tracker. 10 units, 3 trackers.

## Sources (read 5 Dec 2026)
- https://modrinth.com/mod/lithium, https://modrinth.com/mod/lithium/version/mc1.18.2-0.10.2, https://github.com/CaffeineMC/lithium-fabric/blob/mc1.21-0.12.7/lithium-mixin-config.md
- https://modrinth.com/mod/c2me-fabric, https://modrinth.com/mod/c2me-fabric/version/0.2.0+alpha.7.0+1.18.2, https://github.com/RelativityMC/C2ME-fabric
- https://modrinth.com/mod/jade
- https://github.com/squeek502/appleskin, https://modrinth.com/mod/appleskin
