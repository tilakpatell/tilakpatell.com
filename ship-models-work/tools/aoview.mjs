// aoview.mjs <in.glb> <out.glb>: a copy whose colour map is its occlusion map and nothing else, to check the bake lands on the model
const { io } = await import('/home/user/tilakpatell.com/scripts/gen3d/web.mjs'); const nio = await io();
const [i, o] = process.argv.slice(2); const doc = await nio.read(i);
for (const m of doc.getRoot().listMaterials()) { m.setBaseColorTexture(m.getOcclusionTexture()).setMetallicRoughnessTexture(null).setNormalTexture(null).setMetallicFactor(0).setRoughnessFactor(1).setOcclusionTexture(null); }
await nio.write(o, doc);
