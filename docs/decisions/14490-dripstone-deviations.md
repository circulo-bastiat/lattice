# 14490 — dripstone_cluster / large_dripstone: remaining deviations from 1.18.2

The rules (chances, lengths, profile, base search, wind) are vanilla's. RULING (cheap worldgen), these differ:

- Cave floor and ceiling come from the pure noise oracle, not the real blocks, so the feature is identical in every target chunk.
- The rng sequence differs: a fixed set of draws per cluster column; Box-Muller instead of `nextGaussian`.
- No cluster water pools (`canWaterSpawn` reads neighbours across chunks).
- No lava tests in the cluster or the large-dripstone base search; no stalagmite heightmap cap (underground).
- Pointed spikes are not checked for a dripstone-replaceable support block; the bed layer may replace any rock.
