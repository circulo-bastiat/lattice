# #14379: /op /deop /ban /ban-ip /banlist /pardon /pardon-ip /whitelist are not registered

`CommandManager` (.decomp) registers them only under `if (environment.dedicated)`. The single-player integrated
server is built with `dedicated = false`, so vanilla single-player answers these as unknown commands, as MC-Lite
does. With no consumer, `GameProfileArgumentType` is ruled out in `tools/golden/commandargmatrix.json`.
(`/kick` and `/publish` are registered in single-player and exist here.) The issue text said otherwise; the
decompiled source wins.
