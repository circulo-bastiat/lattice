# 13925 — village burial / floating meeting point on slopes

Cause (proved at -13900,145,-13816): the jigsaw assembler let a rigid house (or a draped street whose fictional box sat low) be placed UNDER another
rigid piece's footprint; its shave hollowed the upper piece's plinth. Also the shave skipped columns where a neighbour's plinth stood above natural ground.
Fix: `04t_jigsaw.js` rejects a candidate whose box lies wholly below a placed rigid box with xz overlap (parent excluded); `04u` shave runs for filled pieces even when `from > h`.
structcheck: y>100 village filter removed, burial band back to 2%.
Not addressed: the 3 extra engine villages and piece-layout differences (see 13605-village-starts.md).
