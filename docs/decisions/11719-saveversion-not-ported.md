# #11719 net/minecraft/SaveVersion: not ported (ruling)

SaveVersion is a (id, series) pair; its only behaviour is `isAvailableTo` = series equality, used by vanilla to
refuse loading a save from a different data series (snapshot branches vs "main").

MC-Lite targets one version (1.18.2) with a single series, "main", so `isAvailableTo` is always true.
The data version stamp that matters is already carried by `W.SaveVersionInfo` (src/02q_worldstate.js: levelFormatVersion,
versionId, name, snapshot) and shown in the world list via LevelSummary. A second class would be dead code with no
reachable entry point, so nothing to port and no stage to write.

Revisit only if a non-main series (experimental data packs / snapshots) is ever supported.
