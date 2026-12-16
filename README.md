# claude/houdini-space-out: baked bricks, never merged

These are the Houdini space lane's outputs, kept here until R2's keys reach the Mac (#3001). **Never merge this branch.** Binaries never go into `main`.

`houdini-space/<member>/` holds five members: pillars-1, pillars-2, pillars-3, walls-1, walls-2. Each folder has:
- `meta.json`: the layout, and the atlas scales `gasMax` and `dustMax` for each size;
- `atlas-{256,128,64}.webp`: lossless slice atlases. R is gas and G is dust, each stored as sqrt(v/max); B is ionisation; A is 255;
- `<member>.hip`: the Houdini network that made it.

They were made by `scripts/houdini/space/nebula_bake.py` (#3270) on Houdini 22.0.508.

To use them in the site preview (#3271), copy `houdini-space/` to `public/houdini-space/` in a checkout. Don't commit it there. Then open `?quality=ultra&houdini=pillars-1#/universe`.
