# #14807: the hosted shard wall is 55 minutes

The mirror's snapshot replaces tools/stage-times.json with the real timing feed (branch full-state,
proj/_status/stage-times.json). On 25 Dec that feed planned 2285 s for each of 16 shards, over the 1800 s limit
(75% of 40 min). Wall 40 -> 55 min (limit 2475 s), workflow step 50 -> 70 min, job stays 85.
More shards was not chosen: the mirror has 20 concurrent jobs, 18 shards still would not fit 40 min, and 16 is
written into several files. Headroom is about 8%: the next growth needs slow stages (mobdrawcheck,
playthrough3check, netherstructcheck) cut or split.
