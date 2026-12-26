# 14484 — BlueIce / IceSpike root ported; Iceberg ruled

- **BlueIceFeature**: ported. Preconditions (water at origin or below, packed-ice neighbour not below) and cluster growth (a drawn cell becomes blue ice only next to existing blue ice) match vanilla. Reads outside the feature target return "no match" (the only non-vanilla part).
- **IceSpikeFeature root**: ported (walk down while y>50, `nextInt(5)+1` jump counter, soft set = air/dirt tag/snow_block/ice; root also passes through packed_ice). Shape cells use vanilla's soft set (water and packed_ice removed). Snow-block precondition stays dropped (heightmap start).
- **IcebergFeature**: RULING (cheap worldgen, governing principle): the jittered-ellipse stack stays instead of vanilla's signum-noise berg; rng sequence differs. Ruled deviation, this file is its number.
- **DripstoneClusterFeature**: superseded by #14490, which ported the rules; remaining deviations in 14490-dripstone-deviations.md.
- **SmallDripstoneFeature**: ported; direction and taller-spike tests read the oracle so all nine targets draw alike.
- **FreezeTopLayerFeature**: `snowy=true` ported (.decomp).
