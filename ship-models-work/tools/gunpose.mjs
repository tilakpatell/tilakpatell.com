// gunpose.mjs <in> <out> <yawDeg> <pitchDeg>: the split gun posed (turret yawed, barrels raised), to check the parts move as one should
const { io } = await import('/home/user/tilakpatell.com/scripts/gen3d/web.mjs'); const nio = await io();
const [i, o, y, p] = process.argv.slice(2); const doc = await nio.read(i);
const q = (axis, deg) => { const h = (deg * Math.PI) / 360; return axis === 'y' ? [0, Math.sin(h), 0, Math.cos(h)] : [Math.sin(h), 0, 0, Math.cos(h)]; };
for (const n of doc.getRoot().listNodes()) { if (n.getName() === 'turret') n.setRotation(q('y', +y)); if (n.getName() === 'barrels') n.setRotation(q('x', +p)); }
await nio.write(o, doc);
