# #14822: menu differences from the real client that are kept on purpose

Measured by `tools/realshotcheck.mjs` (854x480, GUI scale 2). Kept:
- Title: Multiplayer and Minecraft Realms stay greyed (no networking, `11228-title-screen.md`). This is all of the title score.
- Options: "Online..." stays greyed (`Options.OWED`).
- Controls: MC-Lite's four extra buttons sit below Done, so vanilla's rows and Done are where vanilla puts them.
- Language: the list holds only the languages built into the file.
- Video: rows that show this machine's own settings (Graphics, distances, VSync) differ; MC-Lite's extras follow vanilla's in the list.
