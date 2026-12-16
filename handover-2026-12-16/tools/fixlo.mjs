// Remake each model's lo cut a little under its budget (the asset test's rounding refuses exactly 8,000), and name scripts/gen3d in its credit.
import fs from 'node:fs';
import path from 'node:path';
const [tree, prefix, rawDir] = process.argv.slice(2);
const { io, webReady } = await import(path.join(tree, 'scripts/gen3d/web.mjs'));
const nio = await io();
const dir = path.join(tree, 'public/models/gen3d');
const names = fs.readdirSync(dir).filter((f) => f.startsWith(prefix) && /^[^.]+\.glb$/.test(f)).map((f) => f.replace(/\.glb$/, ''));
const cf = path.join(tree, 'public/games/credits.json');
const credits = JSON.parse(fs.readFileSync(cf, 'utf8'));
for (const n of names) {
  const doc = await nio.read(path.join(rawDir, `${n.slice(prefix.length)}.glb`));
  let r;
  try { r = await webReady(doc, { tris: 7800, tex: 1024 }); } catch { r = null; }
  if (!r || r.after > 7800 * 1.02) { const d2 = await nio.read(path.join(rawDir, `${n.slice(prefix.length)}.glb`)); r = await webReady(d2, { tris: 7800, tex: 1024, acrossSeams: true }); await nio.write(path.join(dir, `${n}.lo.glb`), d2); }
  else await nio.write(path.join(dir, `${n}.lo.glb`), doc);
  const c = credits[`gen3d/${n}`];
  c.derived = 'Cut to the site’s four detail levels by scripts/gen3d/web.mjs';
  if (!/scripts\/gen3d/.test(c.name)) c.name = `${c.name}; cut for the site by scripts/gen3d`;
  console.log(n, 'lo', Math.round(r.after));
}
fs.writeFileSync(cf, `${JSON.stringify(credits, null, 2)}\n`);
