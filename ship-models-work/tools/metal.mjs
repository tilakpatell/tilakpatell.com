// metal.mjs <glb> <k>: multiply the metal-rough map's metalness (B) by k, in place (paint is not metal: GRAPHICS.md, Surfaces)
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const { io } = await import('/home/user/tilakpatell.com/scripts/gen3d/web.mjs'); const nio = await io();
const [f, k] = process.argv.slice(2); const doc = await nio.read(f); const done = new Set(); const T = '/tmp/claude-0/s/460169544939/scratchpad/ao';
for (const m of doc.getRoot().listMaterials()) { const t = m.getMetallicRoughnessTexture(); if (!t || done.has(t)) continue; done.add(t);
  const ext = t.getMimeType().split('/')[1]; fs.writeFileSync(`${T}/mt.${ext}`, t.getImage());
  execFileSync('convert', [`${T}/mt.${ext}`, '-channel', 'B', '-evaluate', 'multiply', k, '+channel', '-quality', '92', `${T}/mt2.webp`]);
  t.setImage(fs.readFileSync(`${T}/mt2.webp`)).setMimeType('image/webp'); }
await nio.write(f, doc);
