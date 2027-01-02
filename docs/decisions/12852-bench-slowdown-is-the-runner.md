# #12852 — the 15→20 Nov bench slowdown is the runner, not the code

Measured on ONE runner, back to back (A B A B), `benchmicro --reps 5`, by checking out `src/` of each sha and rebuilding:

| sha (bench-data entry) | genMsPerChunk | remeshMsPerSection | entityTickMs60 |
|---|---|---|---|
| 830cdb680 (first entry, 15 Nov) | 24.64 / 24.99 | 0.426 / 0.427 | 0.223 / 0.229 |
| 09fdb8881 (last entry, 20 Nov)  | 24.79 / 25.05 | 0.420 / 0.422 | 0.225 / 0.221 |

The two shas are indistinguishable on one machine, and both read the "slow" values (~24.5 ms, 0.43, 0.22). The 15 Nov
readings (19.8 ms) came from a faster hosted runner. Ruling: no code regression; no code changed. Baselines in
`bench-data` before the mirror move are runner-dependent; the mirror's `bench-run.yml` `shas` input repeats this comparison on demand.
