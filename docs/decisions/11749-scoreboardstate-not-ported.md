# #11749 net/minecraft/scoreboard/ScoreboardState: not ported as a class (ruling)

ScoreboardState is vanilla's PersistentState wrapper that reads/writes the scoreboard as NBT (`data/scoreboard.dat`:
Objectives, PlayerScores, DisplaySlots, Teams).

MC-Lite has no PersistentState/`data/` file layer. The same job is done by `NS.Scoreboard.toJSON/fromJSON`
(src/07zzo2_scoreboard.js), called from the world save (src/16b_save.js: write `scoreboard:`, read on load, `reset()` on
new world). It carries objectives (name, criterion, displayName, renderType), display slots, scores and teams with
members and options. Proven by `tools/scoreboardcheck.mjs` (stage scoreboardcheck): "save round trip", and its
"persistence dropped" break fails the check.

So the behaviour is ported and reachable; a ScoreboardState class would be a dead duplicate. Revisit only if
vanilla-format world import/export is added.
