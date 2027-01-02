# #14461 — genMsPerChunk +25% was real: vanilla village assembly on a BigInt random

One runner (Xeon 8370C), `src/` of each sha, best of 8 over the bench's 7x7 area:

| src | ms/chunk |
|---|---|
| 1525d0641 (last good bench entry) | 25.2 (worktree script), 24.9 |
| 7b21f92a2 (flagged) | 31.4 |
| 7b21f92a2 + this fix's three files | 26.0 |

`benchmicro --spread 5` on the fixed branch: 27.4-27.7, spread 1.0%; before the fix 30.6-30.9. The two methods differ
in absolute value, so compare only within one method. The flagged entry and the baseline were both on the same
runner CPU type (EPYC 7763), and remesh did not move, so this was not runner noise.

Cause (profile): the vanilla-exact work of #13941 (village jigsaw, thousands of shuffle draws through a BigInt
`LegacyRandom`) and #13900 (MineshaftGenerator pieces, so more shell columns in `gateLiquid`). The work stays; it is
done more cheaply with identical output: `LegacyRandom` keeps its 48 bits as two numbers, jigsaw pools and connector
lists are memoised, and the mineshaft liquid gate asks each column's height once.
