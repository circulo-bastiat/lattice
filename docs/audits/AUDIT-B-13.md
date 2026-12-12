# AUDIT-B-13 — src/14m_sleep.js .. 15g_commands.js (13 files) — #12869

Method: script (every `X.name = function|(|=>` export, whole-word count over src/ + tools/; 1 = definition only); grep TODO/FIXME/HACK/OWED.

## TODO/FIXME/HACK
None in the 13 files.

## Dead code — DELETED (count 1 across src/ and tools/)
- `T.keyToText` (14o), `H.iconCacheStats` (15_hud), `O.focusCount` (15f).

## Dead-looking, KEPT
- `H.resetCrackTiles` (15_hud): no caller; it is the atlas-rebuild hook (atlas is built once at startup today). Kept, not proven stale.

## OWED rows
- `Sleep.OWED`: one live row (multiplayer vote UI, moot); rest are struck-history comments. Kept (sleepcheck/usecheck guard).
- `C.OWED` (15e): the 60 builtin/entity items row. Text says block-entity renderer "G17e" is unbuilt, but 14m's note says BE render is built (ER.BE_WORLD_OWED empty): row is possibly stale; guarded by creativecheck, not changed here.
- `O.OWED` (15f): out-of-scope screens, live and used for disabled buttons. `Commands.EXECUTE_OWED = []` and `OWED_NOTE` are guarded by commandcheck.

left: file-by-file read against .decomp of the 15k lines; C.OWED staleness vs item-icon rendering of chests/beds; resetCrackTiles wiring.

## #13460 (15g_commands.js 1601-3200) — partial
Permission level per command checked against .decomp `net/minecraft/server/command/*Command.java` (`hasPermissionLevel`): teleport/tp, kill, spectate, effect, enchant, spreadplayers, tag, attribute, reload, datapack, function, schedule, summon, data, item, loot, setblock, fill, clear, experience/xp, advancement, defaultgamemode, recipe = 2; debug, raid, kick = 3; publish = 4. All **match** src. (save-all/off/on and bossbar have no same-named class in .decomp; not compared.)
- KillCommand: match (tree, return count, single/multiple messages).
- SeedCommand: BUG (fixed) — result was 1; vanilla returns `(int)seed`. Check: tools/cmdaudit13460check.mjs (3 breaks caught).
Not done: syntax-tree, argument-type, result-value and message comparison for the other commands in 1601-3200. Owed.

## #13459 — 15g_commands.js lines 1-1600 vs .decomp *Command.java
- GameModeCommand: BUG (fixed) — tree was `<mode>` argument + `targets`; vanilla is one literal per GameMode with `target` players arg. Feedback/return/permission matched.
- GiveCommand: BUG (fixed) — count was integer(1,6400); vanilla integer(1), so `/give @s diamond 7000` must give `toomanyitems` not an argument error. Per-item cap, stacking, messages matched.
- TimeCommand (set/add/query, return values, presets): match.
- WeatherCommand (6000 default, seconds*20, 1..1000000): match.
- Check: tools/cmdaudit13459check.mjs (6 breaks caught); helpusagecheck/cmdaudit15gcheck expectations updated to vanilla smart usage.

## #13461 — 15g_commands.js lines 3201-4718 vs .decomp *Command.java (PARTIAL: say..playsound compared)
- SayCommand, `me`: match (message greedy, perm 2, result 1, chat.type.announcement).
- MessageCommand: BUG (fixed) — one outgoing feedback line total (targets[0]); vanilla sends one per target. Outgoing gray/italic style: known deviation (flat-string source.send), unchanged.
- PlaySoundCommand: BUG (fixed) — missing `minVolume` float(0,1) node after pitch; no distance rule (beyond max(16,16*vol): skipped unless minVolume>0, else sent at 2 blocks with minVolume) and result was target count, not the count actually sent; all-skipped must throw commands.playsound.failed.
- Check: tools/cmdaudit13461check.mjs (5 breaks caught).
- StopSoundCommand: BUG (fixed) — result was always 1, vanilla returns players.size() (single-player check cannot distinguish; no multi-player harness). Tree and four messages match.
- SpawnPointCommand, SetWorldSpawnCommand: match (tree, perm 2, floor(pos), angle default 0, single/multiple messages, result size / 1).
- GameRuleCommand: BUG (fixed) — set/query returned 1; vanilla returns Rule.getCommandResult (bool 0/1, int = value). Tree/messages/perm match. Check extended (cmdaudit13461check, fails when reverted).
- ListCommand: BUG (fixed) — `/list uuids` printed plain names; vanilla wraps each as commands.list.nameAndId(name, uuid). Result/tree match. Check extended.
- TellRawCommand, TitleCommand: match (players-only targets, perm 2, result = player count, times 0.., sub-literals).
- left: scoreboard, team, forceload, worldborder, clone, locatebiome, placefeature, particle, locate, execute, help.

### #13460 addendum (3rd pass)
- KickCommand, SaveAll/SaveOff/SaveOn: match .decomp (messages, result values, already-on/off/failed exceptions, perm levels).
- Still owed: teleport, effect, enchant, spreadplayers, tag, attribute, datapack, schedule, debug, raid, summon, data, item, loot, setblock, fill, clear, xp, advancement, defaultgamemode, recipe syntax/messages.

### #13460 addendum (4th pass)
- SetBlockCommand, FillCommand (32768 cap, modes, hollow/outline, destroy, failed/toobig), ClearCommand (tree, dry run, failed/success keys), ExperienceCommand/xp (tree, set points validity, query): match .decomp. Benign: clear/xp/effect messages use the source name string, not getDisplayName.
- EffectCommand: BUG (fixed) — `saturation` is an InstantStatusEffect (isInstant) so seconds stay raw ticks and the default is 1; src only treated instant_health/instant_damage. Check: tools/cmdaudit13460check.mjs (6 breaks caught).
- Still owed: teleport, enchant (tree reads ok), spreadplayers, tag, attribute, datapack, schedule, debug, raid, summon, data, item, loot, advancement, defaultgamemode, recipe.

### #13460 addendum (5th pass)
- TagCommand: match .decomp (perm 2, entities arg, add/remove/list tree, word name, 1024-tag cap via addScoreboardTag, failed exceptions, single/multiple messages, result = changed count / list size). Benign: names use the source name string, not getDisplayName.
- EnchantCommand: tree (targets, enchantment, level integer(0), default 1) matches .decomp.
- Still owed: teleport, spreadplayers, attribute, datapack, schedule, debug, raid, summon, data, item, loot, advancement, defaultgamemode, recipe.

### #13460 addendum (6th pass)
- DefaultGameModeCommand: BUG (fixed) — tree was a `<mode>` argument; vanilla is one literal per GameMode (same as /gamemode). Result (players changed by forced mode) and message matched.
- SummonCommand: BUG (fixed) — missing `World.isValid` check (`commands.summon.invalidPosition`); tree (entity, pos, nbt), perm 2, success message matched. Check: tools/cmdaudit13460check.mjs.
- Still owed: teleport, spreadplayers, attribute, datapack, schedule, debug, raid, data, item, loot, advancement, recipe.

### #13460 addendum (7th pass)
- KickCommand: match (tree targets=players, reason; perm 3; result = count). Benign deviation: `reason` is greedy string, vanilla `message` (selectors not expanded).
- PublishCommand: match (perm 4, port 0..65535, alreadyPublished/failed/success, result = port).
- SaveAllCommand / save-off / save-on: match (tree, perm 4, messages, result 1).
- Still owed: teleport, spreadplayers, attribute, data, item, loot, setblock/fill/clear/experience, datapack, schedule, debug, raid.

### #13460 addendum (8th pass)
- SpreadPlayersCommand: tree (center vec2, spreadDistance float(0), maxRange float(1), [under maxHeight int], respectTeams bool, targets entities) and perm 2 match .decomp.
- Still owed: teleport, attribute, data, item, loot, datapack, schedule, debug, raid result/message detail.

### #13460 addendum (9th pass)
- AttributeCommand: match .decomp (perm 2, tree target/attribute get|base set,get|modifier add(add,multiply,multiply_base),remove,value get, scale doubles, uuid arg, result `(int)(v*scale)` / 1, exception arg order for no_modifier and modifier_already_present, message keys).
- Still owed: teleport, data, item, loot, datapack, schedule, debug, raid result/message detail.

### #13460 addendum (10th pass)
- ScheduleCommand: match .decomp (perm 2, function/clear tree, time(0) arg, same_tick, append/replace removal by name, `#tag` naming, created.function/tag messages (id, ticks, time), result `floorMod(time, MAX_INT)`, cleared failure/success args and result = removed count).
- Still owed: teleport, data, item, loot, datapack, debug, raid result/message detail.
### #13461 addendum (3rd session)
- WorldBorderCommand: BUG (fixed) — failures (nochange/small/big/center failed/far, damage amount/buffer failed, warning distance/time failed) were sent as feedback with result 0 or silently accepted; vanilla throws each. Also: `center` takes one vec2 `pos` (was x z doubles), damage args are float, set/add result is (int)(new-old) (was 1), center result 0, damage result (int)value, warning result value, `add … time` adds remaining lerp time, numbers use %.1f (set), %.2f (center/damage), %.0f (get), big/far carry their limit as message arg.
- ForceLoadCommand: BUG (fixed) — `query` listed chunks sorted by (x,z); vanilla sorts the packed long (z major, x unsigned). Rest (tree, 256 cap, messages, results) matches.
- CloneCommand: match (tree, overlap-before-toobig, force/move overlap, read-before-write, count). Deviation: `filtered` takes an exact block state, vanilla a block predicate (tags/partial properties); benign for now.
- Check: tools/cmdaudit13461check.mjs (28 breaks caught); cmdaudit15gcheck expectations updated (100.0, center 5 5).
- left: scoreboard, team, locatebiome, placefeature, particle, locate, execute, help.
- ReloadCommand, SpectateCommand: match (tree, perm, result 0/1, messages; target is `entity()`, player arg `player`).

### #13461 addendum (4th session)
- Vec3ArgumentType.vec3(): BUG (fixed, at M.vec3/M.coord) — absolute integer x/z (no '.') are centered +0.5, y never; `particle` delta is vec3(false) (no centering). Affects every vec3() user (tp, summon, playsound, loot spawn, execute positioned/facing, particle pos).
- LocateCommand/LocateBiomeCommand.sendCoordinates: BUG (fixed) — id printed namespaced, position is bracketed chat.coordinates `[x, ~, z]` (was `x, y, z`), distance is float sqrt.
- ParticleCommand: tree, perm 2, failed/success, result = viewers that saw it: match (pos now centered).
- Check: tools/cmdaudit13461check.mjs (34 breaks caught).
- left: scoreboard, team, placefeature, execute (rest), help.

### #13461 addendum (5th session)
- PlaceFeatureCommand: tree (feature, optional block pos), perm 2, failed/success message, result 1: match. BUG (fixed) — `pos` skipped getLoadedBlockPos's build-limit check (`argument.pos.outofworld`). Unloaded check n/a (chunks generate on demand). Check: tools/cmdaudit13461check.mjs (36 breaks caught; fails with the fix reverted).
- left: scoreboard, team, execute (rest), help.

### #13461 addendum (6th session)
- ScoreboardCommand objectives subtree (list/add/modify displayname+rendertype/remove/setdisplay): tree, perm 2, results (list size / objectives count / 0), messages, default render type: match. (players subtree compared in earlier sessions.)
- TeamCommand: tree, perm 2, all messages and results match except BUG (fixed) — `/team list <team>` joined members in insertion order; vanilla Texts.joinOrdered sorts them. Check: tools/cmdaudit13461check.mjs (37 breaks caught; fails with the fix reverted). Feedback broadcast flag (sendFeedback false) not modelled by source.send: known benign.
- left: execute (rest), help.

### #13461 addendum (7th session)
- ExecuteCommand as / at / in / positioned (lines up to 4718): trees, perm 2, fork results (count of sources), `positioned as` position only, `at` position+rotation, `in` unknown dimension error: match. BUG (fixed) — `positioned <pos>` kept the anchor; vanilla calls withEntityAnchor(FEET). Check: tools/cmdaudit13461check.mjs (38 breaks caught; fails with the fix reverted). Deviation (benign, one dimension live per world): `at` does not switch world to the entity's.
- help: compared in earlier sessions via helpusagecheck (smart usage, #13459).
- left: none.
