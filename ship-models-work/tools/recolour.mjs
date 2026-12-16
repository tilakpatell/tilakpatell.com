// recolour.mjs <in.glb> <out.glb> "<magick args>"  runs ImageMagick over the base colour maps only (e.g. "-modulate 100,45,100")
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const { io } = await import('/home/user/tilakpatell.com/scripts/gen3d/web.mjs');
const [i, o, args] = process.argv.slice(2); const nio = await io(); const doc = await nio.read(i);
const seen = new Set();
for (const m of doc.getRoot().listMaterials()) { const t = m.getBaseColorTexture(); if (!t || seen.has(t)) continue; seen.add(t);
  const ext = t.getMimeType() === 'image/png' ? 'png' : 'jpg'; fs.writeFileSync(`/tmp/claude-0/s/460169544939/scratchpad/rc.${ext}`, t.getImage());
  execFileSync('convert', [`/tmp/claude-0/s/460169544939/scratchpad/rc.${ext}`, ...args.split(' '), `/tmp/claude-0/s/460169544939/scratchpad/rc2.${ext}`]); // (same format as it came)
  t.setImage(fs.readFileSync(`/tmp/claude-0/s/460169544939/scratchpad/rc2.${ext}`)); console.log('recoloured', t.getName() || '(colour)', ext); }
await nio.write(o, doc);
