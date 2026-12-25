# 14024: pillager outpost and woodland mansion starts

Both sets drew their candidate chunk with D-124's legacy sequence; they now use vanilla's RandomSpreadStructurePlacement draw (linear / triangular), proven against java.util.Random.
Outposts gained vanilla's `PillagerOutpostFeature.canGenerate` gate (Random(((x>>4) ^ (z>>4)<<4) ^ seed): nextInt(); nextInt(5)==0, and no village placement candidate chunk within 10 chunks).
Mansions: the engine's sea-level / spread vetoes became vanilla's one test (lowest of 4 corner heights, 5 out from chunk+7 in the carver-rotation direction, >= 60).

DECLARED deviation: the engine's terrain/biome are an approximation of vanilla's, so a start whose gate sits within a block or two of the threshold (or whose biome flips at a quart border) can differ.
Of 37 golden chunks (seed 1337) 3 differ (1 outpost, 2 mansions); the check tolerates at most 3. The mansion layout stays the engine's rectangular reimplementation (04w), so only its start chunk and id are compared.
