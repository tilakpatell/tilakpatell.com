// Ringed worlds in the generated universe, near the start: each sector's
// planets with a ring band, its family by the photoreal ring's profile, and
// the star it turns round, for ring-shots.mjs's --planet.
//
//   node scripts/houdini/space/rings/find-ringed.mjs [--sectors 0,0;1,0;-1,0] [--most 12]
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { parseArgs } from '../../../lib/args.mjs';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const args = parseArgs(process.argv.slice(2));
const sectors = String(args.sectors ?? '0,0;1,0;0,1;-1,0;0,-1').split(';').map((s) => s.split(',').map(Number));
const most = Number(args.most ?? 12);
const server = await createServer({ root: ROOT, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null } });
try {
  const gen = await server.ssrLoadModule('/src/components/expanse/shared/gen.js');
  const { ringProfile } = await server.ssrLoadModule('/src/lib/space/ringProfile.js');
  const { resolvePlace } = await server.ssrLoadModule('/src/components/universe/places/resolve.js');
  const { fullOf, lightShare } = await server.ssrLoadModule('/src/lib/space/starlight.js');
  let n = 0;
  for (const [sx, sz, sy = 0] of sectors) {
    const sector = gen.fullSector(gen.UNIVERSE, sx, sy, sz, { things: false });
    for (const sys of sector.systems ?? []) {
      for (const p of sys.planets ?? []) {
        if (!p.ringBand) continue;
        const seed = Number(BigInt.asUintN(32, BigInt(p.seed ?? 0)));
        const fam = ringProfile(seed, { width: 64 }).family;
        const at = resolvePlace(p.id)?.at ?? null;
        // (how much of its star's light it gets: near.js lights it so, lib/space/starlight.js)
        const out = at && sys.at ? Math.hypot(at[0] - sys.at[0], at[1] - sys.at[1], at[2] - sys.at[2]) : 0;
        const share = +lightShare(out, fullOf(sys.star)).toFixed(3);
        console.log(JSON.stringify({ id: p.id, family: fam, share, radius: +p.radius.toFixed(1), inner: +p.ringBand.inner.toFixed(1), outer: +p.ringBand.outer.toFixed(1), star: sys.star?.class, at: at?.map(Math.round) }));
        if (++n >= most) break;
      }
      if (n >= most) break;
    }
    if (n >= most) break;
  }
} finally {
  await server.close();
}
