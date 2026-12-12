# #12909 — kelp / seagrass / geode: ruled deviations

Feature runs execute once per target chunk with an identically seeded rng, so a draw must never depend on a world read that can differ between targets (chunk-edge rule, see 04k header).

- **kelp (04m):** the head state `nextInt(4)` is drawn up front on every run; vanilla draws `nextInt(4)+20` only when a head is placed. Ruled: kept, cheap-worldgen deviation. Also kept: early return unless the floor block is solid, and capping an early-stopped stalk without vanilla's `!below.is(kelp)` test. Effect: kelp stream after a failed kelp differs; densities are measured by the referee, not bit-compared.
- **seagrass (04m):** the tall/short die is drawn unconditionally (vanilla: only when water is at the cell). The feature rng is not Java's bit stream, so draw kind is unobservable. Ruled: kept.
- **geode (04n):** `noise_multiplier` uses a position hash, not NormalNoise. Ruled: kept; shell thresholds match `GeodeLayerThicknessConfig`.
- **tree (04k):** the world bottom/top bound test is not repeated (scratch/world range enforces it).
- **spring (04m):** a census read outside the target chunk aborts placement. Ruled: kept.
