// mrstats.mjs <glb…>: per file, metallic/roughness factors and the metal-rough map's mean and spread (B = metal, G = rough), occlusion present
import { execFileSync } from 'node:child_process'; import fs from 'node:fs';
const { io } = await import('/home/user/tilakpatell.com/scripts/gen3d/web.mjs'); const nio = await io();
for (const f of process.argv.slice(2)) { const doc = await nio.read(f);
  for (const m of doc.getRoot().listMaterials()) { const t = m.getMetallicRoughnessTexture(); let st = 'no map';
    if (t) { const ext = t.getMimeType().split('/')[1]; const tmp = `/tmp/claude-0/s/460169544939/scratchpad/mr.${ext}`; fs.writeFileSync(tmp, t.getImage());
      st = execFileSync('convert', [tmp, '-resize', '512x512', '-format', 'G mean %[fx:mean.g] sd %[fx:standard_deviation.g]  B mean %[fx:mean.b] sd %[fx:standard_deviation.b]', 'info:']).toString(); }
    console.log(f.split('/').pop(), '| metal', m.getMetallicFactor(), 'rough', m.getRoughnessFactor(), '| ao', !!m.getOcclusionTexture(), '|', st); } }
