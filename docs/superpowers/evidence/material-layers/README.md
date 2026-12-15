# Material layers on disk

Run `node scripts/bf2017-layers-audit.mjs > docs/superpowers/evidence/material-layers/audit.json` at the repository root. It reads the JSON header of each GLB under `public/models/galaxy/` and writes the counts and gaps in file order. [Results](audit.md) are for the files in this checkout. A URL in the asset manifest alone is outside this run.

To compare one file with a source that carries shader and texture metadata, pass the served GLB and then the source GLB. For a whole tree, pass two directories with the same relative paths. The audit looks for embedded information, then a unique material name, then a unique shared texture name. An unknown match still gets the texture coordinate check. A declared layer without a standard binding can be baked into a combined map. Check that before treating a reported gap as a visual fault.
