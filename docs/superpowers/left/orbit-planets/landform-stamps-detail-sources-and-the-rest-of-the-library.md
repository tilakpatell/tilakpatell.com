# Landform stamps: detail sources and the rest of the library

For the landform presets lane. These stamps stand under the bake's finest texel and are drawn at runtime: the Matterhorn's cirques, Guilin's towers, Monument Valley's buttes, the dunes. They are upsampled from Copernicus GLO-90 today. Still to do:
- **Better sources for them:**
  - GLO-30, or USGS 3DEP at 10 m or 1 m, for Earth;
  - HiRISE DTMs at 1 m for Mars's small forms (gullies, dunes, layered mesas).
- **Missing from the library:**
  - a delta (barely shows in elevation; it may need bathymetry, or a shape drawn from a flow field);
  - badlands;
  - barchan dunes;
  - a strato-volcano chain on an arc (the Cascades);
  - Tharsis's three shields, which cross MOLA's tiles;
  - icy moons, where the real-planets lane finds a DEM worth using.
- **A wider window for the Ethiopian Rift,** so both shoulders show.
- **Runtime drawing of detail stamps,** in the terrain lead's files.
