// Time the two spatial queries for a rendered flight frame, at cruise and at
// a corner shared by eight sectors. Pass a checkout to compare its revision.
import { resolve } from 'node:path';
import { createServer } from 'vite';

const root = resolve(process.argv[2] ?? '.');
const server = await createServer({ root, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const { fullSector, UNIVERSE } = await server.ssrLoadModule('/src/components/expanse/shared/gen.js');
  const { MESH_NEAR, THING_DISC, thingsAround } = await server.ssrLoadModule('/src/components/expanse/scene/nearThings.js');
  const { THING_KINDS } = await server.ssrLoadModule('/src/components/expanse/gen/things.js');
  const { SECTOR } = await server.ssrLoadModule('/src/lib/space/address.js');
  const sectors = new Map();
  for (let z = 0; z <= 1; z++) {
    for (let y = -1; y <= 0; y++) {
      for (let x = -1; x <= 0; x++) sectors.set(`${x},${y},${z}`, fullSector(UNIVERSE, x, y, z));
    }
  }
  const reach = MESH_NEAR * Math.max(...THING_KINDS.map((kind) => kind.size[1]));
  const poses = { cruise: [8000, 6000, 15000], corner: [-SECTOR / 2, -SECTOR / 2, SECTOR / 2] };
  for (const [pose, origin] of Object.entries(poses)) {
    let lookups = 0;
    let contacts = 0;
    let checksum = 0;
    const sectorAt = (x, y, z) => {
      lookups++;
      return sectors.get(`${x},${y},${z}`);
    };
    const visit = (s, i, d) => {
      contacts++;
      checksum = (Math.imul(checksum, 31) + s.things.slot[i] + Math.round(d)) | 0;
    };
    const samples = [];
    for (let frame = 0; frame < 1200; frame++) {
      const offset = (frame % 200) - 100;
      const cam = [origin[0] + 3 * offset, origin[1] - offset, origin[2] + 2 * offset];
      const start = performance.now();
      thingsAround(sectorAt, cam, reach, visit);
      thingsAround(sectorAt, cam, THING_DISC, visit);
      if (frame >= 200) samples.push(performance.now() - start);
    }
    samples.sort((a, b) => a - b);
    console.log(JSON.stringify({ pose, lookupsPerFrame: lookups / 1200, contacts, checksum, medianMs: samples[500], p95Ms: samples[950] }));
  }
} finally {
  await server.close();
}
