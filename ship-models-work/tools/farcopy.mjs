// farcopy.mjs <in.glb> <out.glb> <tris> <tex>  a textured far copy: the fine model simplified (UVs kept), its maps at <tex>
const { io, webReady } = await import('/home/user/tilakpatell.com/scripts/gen3d/web.mjs');
const [i, o, tris, tex] = process.argv.slice(2); const nio = await io(); const doc = await nio.read(i);
let r; try { r = await webReady(doc, { tris: +tris, tex: +tex }); } catch { const d2 = await nio.read(i); r = await webReady(d2, { tris: +tris, tex: +tex, acrossSeams: true }); await nio.write(o, d2); console.log('across seams', Math.round(r.after)); process.exit(0); }
if (r.after > +tris * 1.1) { const d2 = await nio.read(i); r = await webReady(d2, { tris: +tris, tex: +tex, acrossSeams: true }); await nio.write(o, d2); console.log('across seams', Math.round(r.after)); }
else { await nio.write(o, doc); console.log('kept seams', Math.round(r.after)); }
