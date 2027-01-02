# #13026 — piston.js:95 survivor is EQUIVALENT

`if (state === 0 || !P.ready) return P.NORMAL;` -> `if (!state === 0 || ...)`.
The mutant makes the state-0 shortcut dead, so air falls through to `pushReaction[S.block[0]]`.
State 0 is air (D-103), block 0, and the golden table (`tools/golden/push-reaction-1.18.2.tsv`, line 22) gives
`air NORMAL` = 0 = `P.NORMAL`. Same result, so no assertion can tell them apart; the line is only a fast path.
(`piston11604check` already asserts `reactionOf(0) === NORMAL`.)
